import { getMasterDef } from "./dnaCatalog";
import { SeededRng } from "./rng";
import type {
  BattleEvent,
  BattleEventKind,
  BattleResult,
  ColorFamily,
  EvaluatedHero,
  FighterSnapshot,
  HeroBuild,
  PositionSlot,
} from "./types";
import { evaluateHero } from "./weaponGen";

interface Combatant {
  id: string;
  name: string;
  team: "A" | "B";
  position: PositionSlot;
  focus: PositionSlot;
  evalHero: EvaluatedHero;
  hp: number;
  maxHp: number;
  shield: number;
  atb: number;
  poison: number;
  burn: number;
  powerStacks: number; // +0.20 per stack etc.
  actionsTaken: number;
  hitsTaken: number;
  parryReady: boolean;
  lostHpThresholds: number;
  alive: boolean;
}

const POS_ORDER: PositionSlot[] = ["front", "mid", "back"];

function hasMaster(c: Combatant, defId: string) {
  return c.evalHero.activeMasters.find((m) => m.defId === defId);
}
function hasBright(c: Combatant, defId: string) {
  return c.evalHero.activeBrights.find((b) => b.defId === defId);
}
function hasFlaw(c: Combatant, defId: string) {
  return c.evalHero.activeFlaws.some((f) => f.defId === defId);
}
function hasSynergy(c: Combatant, synId: string) {
  return c.evalHero.activeSynergies.some((s) => s.id === synId);
}
function hasRelicTag(c: Combatant, tag: string) {
  return Object.values(c.evalHero.hero.equipment).some(
    (item) => item?.specialTag === tag
  );
}

function makeSnapshots(all: Combatant[]): FighterSnapshot[] {
  return all.map((c) => ({
    id: c.id,
    name: c.name,
    team: c.team,
    position: c.position,
    focus: c.focus,
    hp: Math.max(0, Math.round(c.hp)),
    maxHp: Math.round(c.maxHp),
    shield: Math.max(0, Math.round(c.shield)),
    atb: Math.max(0, Math.min(100, Math.round(c.atb))),
    poison: c.poison,
    burn: c.burn,
    powerStacks: c.powerStacks,
    alive: c.alive,
    weapon: c.evalHero.hero.weapon,
  }));
}

function pickTarget(
  actor: Combatant,
  enemies: Combatant[]
): Combatant | undefined {
  const alive = enemies.filter((e) => e.alive);
  if (!alive.length) return undefined;

  const desired: PositionSlot = hasFlaw(actor, "f_stubborn")
    ? "front"
    : actor.focus;

  const exact = alive.find((e) => e.position === desired);
  if (exact) return exact;

  // Fallback to nearest living line
  for (const pos of POS_ORDER) {
    const found = alive.find((e) => e.position === pos);
    if (found) return found;
  }
  return alive[0];
}

function currentPower(c: Combatant, suddenDeathMult: number): number {
  let p = c.evalHero.stats.power * (1 + c.powerStacks);
  if (hasBright(c, "b_braise_rage") && c.hp / c.maxHp < 0.6) {
    p *= 1.25;
  }
  if (hasSynergy(c, "syn_braise_seve") && c.hp / c.maxHp < 0.65) {
    p *= 1.2;
  }
  if (hasRelicTag(c, "start_poisoned")) {
    p *= 1.15;
  }
  return p * suddenDeathMult;
}

/**
 * Deterministic ATB Auto-Battler Engine (supports 1v1, 2v2, 3v3, asymmetric 3v1...).
 */
export function simulateBattle(
  teamAHeroes: HeroBuild[],
  teamBHeroes: HeroBuild[],
  seed: number
): BattleResult {
  const rng = new SeededRng(seed);
  const events: BattleEvent[] = [];

  const toCombatant = (h: HeroBuild, team: "A" | "B", idx: number): Combatant => {
    const ev = evaluateHero(h);
    return {
      id: `${team}_${idx}_${h.id}`,
      name: h.name,
      team,
      position: h.position,
      focus: h.focus,
      evalHero: ev,
      hp: ev.stats.hp,
      maxHp: ev.stats.hp,
      shield: 0,
      atb: 0,
      poison: 0,
      burn: 0,
      powerStacks: 0,
      actionsTaken: 0,
      hitsTaken: 0,
      parryReady: Boolean(hasBright({ evalHero: ev } as Combatant, "b_echo_parade")),
      lostHpThresholds: 0,
      alive: true,
    };
  };

  const teamA = teamAHeroes.map((h, i) => toCombatant(h, "A", i));
  const teamB = teamBHeroes.map((h, i) => toCombatant(h, "B", i));
  const all = [...teamA, ...teamB];

  const pushEvent = (
    tick: number,
    kind: BattleEventKind,
    text: string,
    extra: Partial<BattleEvent> = {}
  ) => {
    events.push({
      tick,
      kind,
      text,
      ...extra,
      snapshots: makeSnapshots(all),
    });
  };

  // Start-of-battle triggers
  for (const c of all) {
    const enemies = c.team === "A" ? teamB : teamA;
    const allies = c.team === "A" ? teamA : teamB;

    if (hasBright(c, "b_givre_haste")) c.atb += 30;
    if (hasFlaw(c, "f_exposed")) {
      c.poison += 2;
      c.atb += 25;
    }
    if (hasRelicTag(c, "start_poisoned")) c.poison += 2;
    if (hasRelicTag(c, "start_shield") || hasBright(c, "b_eclat_bouclier")) {
      c.shield += Math.round(c.maxHp * 0.14);
    }
    if (hasMaster(c, "m_eclat_egide")) {
      for (const a of allies) a.shield += Math.round(a.maxHp * 0.1);
    }
    if (hasBright(c, "b_venin_nuage")) {
      const frontEnemy = pickTarget(c, enemies);
      if (frontEnemy) frontEnemy.poison += 2;
    }
  }

  const initialSnapshots = makeSnapshots(all);
  pushEvent(0, "start", "Début du combat ! Les Armes-Pixels s'illuminent.");

  const applyHeal = (
    tick: number,
    target: Combatant,
    rawAmount: number,
    suddenDeathHealMult: number,
    reason: string,
    sourceId?: string
  ) => {
    if (!target.alive || rawAmount <= 0) return;
    let amount = rawAmount * suddenDeathHealMult;
    if (hasFlaw(target, "f_no_heal")) amount *= 0.25;
    if (hasSynergy(target, "syn_braise_seve") && target.hp / target.maxHp < 0.65) {
      amount *= 1.2;
    }
    amount = Math.round(amount);
    if (amount <= 0) return;

    const seveMaster = hasMaster(target, "m_seve_ecorce");
    if (seveMaster?.corruptedByFaille) {
      target.shield += amount;
      pushEvent(tick, "shield", `${target.name} convertit ${amount} soin en Bouclier (${reason}).`, {
        actorId: sourceId ?? target.id,
        targetId: target.id,
        amount,
        fxKey: "divine-shield",
        color: "seve",
      });
      return;
    }

    const before = target.hp;
    target.hp = Math.min(target.maxHp, target.hp + amount);
    const actual = Math.round(target.hp - before);
    const overflow = amount - actual;

    if (overflow > 0 && hasRelicTag(target, "overheal_shield")) {
      target.shield += overflow;
    }

    if (actual > 0) {
      pushEvent(tick, "heal", `${target.name} récupère +${actual} PV (${reason}).`, {
        actorId: sourceId ?? target.id,
        targetId: target.id,
        amount: actual,
        fxKey: "heal",
        color: "seve",
      });
    }
  };

  const checkFusionThreshold = (target: Combatant) => {
    const fusion = hasMaster(target, "m_braise_fusion");
    if (!fusion) return;
    const lostPct = (target.maxHp - target.hp) / target.maxHp;
    const newCount = Math.floor(lostPct / 0.15);
    if (newCount > target.lostHpThresholds) {
      const gained = newCount - target.lostHpThresholds;
      target.lostHpThresholds = newCount;
      const perStack = fusion.corruptedByFaille ? 0.35 : 0.2;
      target.powerStacks += gained * perStack * fusion.powerMultiplier;
    }
  };

  const applyDamage = (
    tick: number,
    attacker: Combatant | null,
    target: Combatant,
    rawDmg: number,
    opts: {
      ignoreShield?: boolean;
      fxKey?: string;
      color?: ColorFamily;
      label?: string;
      isUltimate?: boolean;
      allowCounter?: boolean;
      isIntercepted?: boolean;
      suddenDeathMult: number;
      suddenDeathHealMult: number;
    }
  ): number => {
    if (!target.alive || rawDmg <= 0) return 0;

    // Dodge check (only on direct attacks with an attacker)
    if (attacker && opts.allowCounter !== false && !opts.isIntercepted) {
      let dodge = 0;
      const mirage = hasMaster(target, "m_echo_mirage");
      if (mirage) dodge += mirage.corruptedByFaille ? 0.34 : 0.22;
      if (hasBright(target, "b_echo_vitesse")) dodge += 0.12;
      if (dodge > 0 && rng.chance(Math.min(0.55, dodge))) {
        if (mirage) target.atb = Math.min(100, target.atb + 25);
        if (hasSynergy(target, "syn_givre_echo")) {
          attacker.atb = Math.max(0, attacker.atb - 12);
          target.atb = Math.min(100, target.atb + 12);
        }
        pushEvent(tick, "trigger", `${target.name} esquive l'attaque de ${attacker.name} (+ATB) !`, {
          actorId: target.id,
          targetId: attacker.id,
          fxKey: "parry",
          color: "echo",
        });
        if (mirage?.corruptedByFaille && attacker.alive) {
          applyDamage(tick, target, attacker, currentPower(target, opts.suddenDeathMult) * 0.75, {
            fxKey: "sword-slash",
            color: "echo",
            label: "Reflet Parfait",
            allowCounter: false,
            suddenDeathMult: opts.suddenDeathMult,
            suddenDeathHealMult: opts.suddenDeathHealMult,
          });
        }
        return 0;
      }
    }

    // Resist mitigation
    const resistFactor = 1 - target.evalHero.stats.resist / (target.evalHero.stats.resist + 65);
    let dmg = Math.max(4, Math.round(rawDmg * resistFactor));

    // Parade d'Acier
    if (target.parryReady && dmg > target.maxHp * 0.08) {
      dmg = Math.round(dmg * 0.75);
      target.parryReady = false;
    }

    let remaining = dmg;
    if (!opts.ignoreShield && target.shield > 0) {
      const absorbed = Math.min(target.shield, remaining);
      target.shield -= absorbed;
      remaining -= absorbed;
    }

    target.hp = Math.max(0, target.hp - remaining);
    const hitIncrement = hasSynergy(target, "syn_eclat_echo") && opts.isIntercepted ? 2 : 1;
    target.hitsTaken += hitIncrement;
    checkFusionThreshold(target);

    pushEvent(
      tick,
      opts.isUltimate ? "ultimate" : opts.isIntercepted ? "intercept" : "attack",
      opts.label
        ? `${opts.label} : ${target.name} subit ${dmg} dégâts${remaining < dmg ? " (bouclier)" : ""}.`
        : `${attacker ? attacker.name : "Effet"} inflige ${dmg} dégâts à ${target.name}.`,
      {
        actorId: attacker?.id,
        targetId: target.id,
        amount: dmg,
        fxKey: opts.fxKey ?? "hit-spark",
        color: opts.color ?? attacker?.evalHero.dominantColor ?? "braise",
        isUltimate: opts.isUltimate,
      }
    );

    // Ally-hit ATB triggers (boots/relic)
    const targetAllies = target.team === "A" ? teamA : teamB;
    for (const ally of targetAllies) {
      if (ally.alive && ally.id !== target.id && hasRelicTag(ally, "ally_hit_atb")) {
        ally.atb = Math.min(100, ally.atb + 10);
      }
    }

    // Check Execution (Corrupted Sentence Ardente)
    if (attacker && target.alive) {
      const exec = hasMaster(attacker, "m_braise_execution");
      if (exec?.corruptedByFaille && target.hp / target.maxHp <= 0.2) {
        target.hp = 0;
        attacker.atb = Math.min(100, attacker.atb + 50);
        pushEvent(tick, "ultimate", `Bûcher Sans Merci ! ${attacker.name} exécute ${target.name} (+50% ATB) !`, {
          actorId: attacker.id,
          targetId: target.id,
          fxKey: "fire-ring",
          color: "braise",
          isUltimate: true,
        });
      }
    }

    // KO check
    if (target.hp <= 0 && target.alive) {
      target.alive = false;
      target.atb = 0;
      pushEvent(tick, "ko", `${target.name} tombe au combat !`, {
        actorId: attacker?.id,
        targetId: target.id,
        fxKey: "dark-explosion",
        color: "faille",
      });
      return dmg;
    }

    // Reactive counter-triggers on living target
    if (attacker && attacker.alive && target.alive && opts.allowCounter !== false) {
      // Bastion de Ronces / Armor Thorns
      const ronces = hasMaster(target, "m_seve_ronces");
      if (ronces) {
        const pct = ronces.corruptedByFaille ? 0.4 : 0.22;
        const thornDmg = Math.max(5, Math.round(dmg * pct * ronces.powerMultiplier));
        applyDamage(tick, target, attacker, thornDmg, {
          fxKey: "thorns",
          color: "seve",
          label: ronces.corruptedByFaille ? "Ronces Sanguines" : "Bastion de Ronces",
          allowCounter: false,
          suddenDeathMult: opts.suddenDeathMult,
          suddenDeathHealMult: opts.suddenDeathHealMult,
        });
        if (ronces.corruptedByFaille && attacker.alive) attacker.poison += 1;
        if (target.hitsTaken > 0 && target.hitsTaken % 4 === 0) {
          const enemyTeam = target.team === "A" ? teamB : teamA;
          for (const e of enemyTeam.filter((x) => x.alive)) {
            applyDamage(tick, target, e, currentPower(target, opts.suddenDeathMult) * 0.65 * ronces.powerMultiplier, {
              fxKey: "thorns",
              color: "seve",
              label: "ULTIME Tempête d'Épines",
              isUltimate: true,
              allowCounter: false,
              suddenDeathMult: opts.suddenDeathMult,
              suddenDeathHealMult: opts.suddenDeathHealMult,
            });
          }
        }
      } else if (hasRelicTag(target, "thorns_counter")) {
        applyDamage(tick, target, attacker, Math.max(4, Math.round(dmg * 0.15)), {
          fxKey: "thorns",
          color: "seve",
          label: "Écorce Épineuse",
          allowCounter: false,
          suddenDeathMult: opts.suddenDeathMult,
          suddenDeathHealMult: opts.suddenDeathHealMult,
        });
      }

      // Égide Martyre (corrupted) redistributes taken hits as ally heal
      const egide = hasMaster(target, "m_eclat_egide");
      if (egide?.corruptedByFaille) {
        const injuredAlly = targetAllies
          .filter((a) => a.alive && a.id !== target.id)
          .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (injuredAlly) {
          applyHeal(tick, injuredAlly, dmg * 0.4, opts.suddenDeathHealMult, "Égide Martyre", target.id);
        }
      }

      // Arc Réflexe on intercept
      if (opts.isIntercepted && hasBright(target, "b_echo_arc")) {
        applyDamage(tick, target, attacker, currentPower(target, opts.suddenDeathMult) * 0.45, {
          fxKey: "spark-arc",
          color: "echo",
          label: "Arc Réflexe",
          allowCounter: false,
          suddenDeathMult: opts.suddenDeathMult,
          suddenDeathHealMult: opts.suddenDeathHealMult,
        });
      }

      // Contre-Écho (Master Node)
      const riposte = hasMaster(target, "m_echo_riposte");
      if (riposte) {
        const threshold = riposte.corruptedByFaille ? 2 : 3;
        if (target.hitsTaken > 0 && target.hitsTaken % threshold === 0) {
          const mult = (riposte.corruptedByFaille ? 1.15 : 0.8) * riposte.powerMultiplier;
          const enemyTeam = target.team === "A" ? teamB : teamA;
          if (target.hitsTaken % 4 === 0) {
            for (const e of enemyTeam.filter((x) => x.alive)) {
              applyDamage(tick, target, e, currentPower(target, opts.suddenDeathMult) * mult, {
                fxKey: "lightning-strike",
                color: "echo",
                label: "ULTIME Contre-Écho",
                isUltimate: true,
                allowCounter: false,
                suddenDeathMult: opts.suddenDeathMult,
                suddenDeathHealMult: opts.suddenDeathHealMult,
              });
            }
          } else {
            applyDamage(tick, target, attacker, currentPower(target, opts.suddenDeathMult) * mult, {
              fxKey: "spark-arc",
              color: "echo",
              label: "Contre-Écho",
              allowCounter: false,
              suddenDeathMult: opts.suddenDeathMult,
              suddenDeathHealMult: opts.suddenDeathHealMult,
            });
          }
          if (hasSynergy(target, "syn_givre_echo")) {
            attacker.atb = Math.max(0, attacker.atb - 12);
          }
        }
      }
    }

    return dmg;
  };

  // --- Main ATB Simulation Loop ---
  const MAX_TICKS = 90;
  let tick = 0;

  while (
    tick < MAX_TICKS &&
    teamA.some((c) => c.alive) &&
    teamB.some((c) => c.alive)
  ) {
    tick++;
    const suddenDeathStep = Math.max(0, Math.floor((tick - 20) / 5));
    const suddenDeathMult = 1 + suddenDeathStep * 0.2;
    const suddenDeathHealMult = Math.max(0.25, 1 - suddenDeathStep * 0.15);

    if (tick === 21 || (tick > 21 && (tick - 21) % 5 === 0)) {
      pushEvent(
        tick,
        "sudden_death",
        `Mort Subite palier ${suddenDeathStep + 1} : Dégâts +${Math.round((suddenDeathMult - 1) * 100)}% !`,
        { fxKey: "fire-ring", color: "braise" }
      );
    }

    // Advance ATB gauges until at least one living fighter reaches 100
    const living = all.filter((c) => c.alive);
    let minSteps = Infinity;
    for (const c of living) {
      const rem = Math.max(0, 100 - c.atb);
      const steps = rem / c.evalHero.stats.speed;
      if (steps < minSteps) minSteps = steps;
    }
    for (const c of living) {
      c.atb += c.evalHero.stats.speed * minSteps;
    }

    // Pick highest ATB fighter
    living.sort((a, b) => b.atb - a.atb || b.evalHero.stats.speed - a.evalHero.stats.speed);
    const actor = living[0];
    if (!actor || !actor.alive) break;

    actor.atb = Math.max(0, actor.atb - 100);
    actor.actionsTaken += 1;
    if (hasBright(actor, "b_echo_parade")) actor.parryReady = true;

    const allies = actor.team === "A" ? teamA : teamB;
    const enemies = actor.team === "A" ? teamB : teamA;

    // 1. Start-of-turn DoTs (Poison / Burn)
    if (actor.poison > 0 && actor.alive) {
      const pDmg = Math.round(actor.maxHp * 0.032 * actor.poison * suddenDeathMult);
      applyDamage(tick, null, actor, pDmg, {
        ignoreShield: true,
        fxKey: "poison-cloud",
        color: "venin",
        label: `Poison (×${actor.poison})`,
        allowCounter: false,
        suddenDeathMult,
        suddenDeathHealMult,
      });
      // Symbiotic Alchemy synergy heals living enemies who have it
      for (const e of enemies.filter((x) => x.alive && hasSynergy(x, "syn_seve_venin"))) {
        applyHeal(tick, e, e.maxHp * 0.04, suddenDeathHealMult, "Alchimie Symbiotique", e.id);
      }
      if (!actor.alive) continue;
    }

    if (actor.burn > 0 && actor.alive) {
      const bDmg = Math.round(actor.maxHp * 0.03 * actor.burn * suddenDeathMult);
      actor.burn = Math.max(0, actor.burn - 1);
      applyDamage(tick, null, actor, bDmg, {
        fxKey: "fireball",
        color: "braise",
        label: "Brûlure",
        allowCounter: false,
        suddenDeathMult,
        suddenDeathHealMult,
      });
      if (!actor.alive) continue;
    }

    // 2. Start-of-turn sustain / support triggers
    const ecorce = hasMaster(actor, "m_seve_ecorce");
    if (ecorce) {
      applyHeal(tick, actor, actor.maxHp * 0.07 * ecorce.powerMultiplier, suddenDeathHealMult, "Écorce Tardive", actor.id);
    }
    if (hasBright(actor, "b_seve_vital")) {
      applyHeal(tick, actor, actor.maxHp * 0.04, suddenDeathHealMult, "Pousse Tenace", actor.id);
    }
    const halo = hasMaster(actor, "m_eclat_halo");
    if (halo) {
      const slowest = allies
        .filter((a) => a.alive && a.id !== actor.id)
        .sort((a, b) => a.atb - b.atb)[0];
      if (slowest) {
        slowest.atb = Math.min(100, slowest.atb + 12);
      }
    }
    if (hasFlaw(actor, "f_pacifist")) {
      actor.shield += Math.round(actor.maxHp * 0.1);
    }

    // 3. Pick target & compute Frontline Coverage (Couverture de Ligne)
    const target = pickTarget(actor, enemies);
    if (!target) break;

    const frontEnemy = enemies.find((e) => e.alive && e.position === "front");
    let interceptPct = 0;
    if (frontEnemy && frontEnemy.id !== target.id) {
      const baseCov = target.position === "mid" ? 25 : 45;
      const totalCov = Math.min(80, baseCov + frontEnemy.evalHero.stats.interceptionBonus);
      const effectiveCov = totalCov * (1 - actor.evalHero.stats.percee / 100);
      interceptPct = Math.max(0, Math.min(0.8, effectiveCov / 100));
    }

    // 4. Base Attack Damage
    let baseDmg = currentPower(actor, suddenDeathMult) * (0.95 + rng.next() * 0.12);
    if (hasFlaw(actor, "f_fragile_blade")) baseDmg *= 0.75;
    if (hasFlaw(actor, "f_pacifist")) baseDmg *= 0.5;
    if (hasFlaw(actor, "f_stubborn") && target.position === "front") baseDmg *= 1.28;
    if (hasMaster(actor, "m_braise_execution") && target.hp / target.maxHp < 0.5) {
      baseDmg *= 1.45;
    }
    if (hasRelicTag(actor, "crit_surge") && actor.actionsTaken % 3 === 0) {
      baseDmg *= 1.25;
    }

    // Overheat self-damage flaw
    if (hasFlaw(actor, "f_overheat")) {
      actor.hp = Math.max(1, actor.hp - Math.round(actor.maxHp * 0.05));
      checkFusionThreshold(actor);
    }

    // Split damage if Frontline Coverage intercepts!
    const mainFx =
      actor.evalHero.dominantColor === "braise"
        ? "heavy-cleave"
        : actor.evalHero.dominantColor === "givre"
        ? "ice-lance"
        : actor.evalHero.dominantColor === "venin"
        ? "void-orb"
        : "sword-slash";

    let totalDealt = 0;
    if (interceptPct > 0.02 && frontEnemy && frontEnemy.alive) {
      const interceptedRaw = baseDmg * interceptPct;
      const directRaw = baseDmg * (1 - interceptPct);
      totalDealt += applyDamage(tick, actor, frontEnemy, interceptedRaw, {
        fxKey: "shield-block",
        color: "eclat",
        label: `${frontEnemy.name} intercepte (${Math.round(interceptPct * 100)}%) pour ${target.name}`,
        isIntercepted: true,
        suddenDeathMult,
        suddenDeathHealMult,
      });
      if (target.alive) {
        totalDealt += applyDamage(tick, actor, target, directRaw, {
          fxKey: mainFx,
          color: actor.evalHero.dominantColor,
          label: `${actor.name} perce vers ${target.name}`,
          suddenDeathMult,
          suddenDeathHealMult,
        });
      }
    } else {
      totalDealt += applyDamage(tick, actor, target, baseDmg, {
        fxKey: mainFx,
        color: actor.evalHero.dominantColor,
        suddenDeathMult,
        suddenDeathHealMult,
      });
    }

    // 5. On-hit passive effects (Poison, Burn, ATB steal, Lifesteal)
    if (target.alive && actor.alive) {
      if (hasBright(actor, "b_braise_etincelle")) target.burn += 1;
      const veninMaster = hasMaster(actor, "m_venin_fissure");
      if (veninMaster) target.poison += veninMaster.corruptedByFaille ? 3 : 2;
      if (hasBright(actor, "b_venin_ombre") && target.position !== "front") {
        target.poison += 1;
      }
      const givreDist = hasMaster(actor, "m_givre_distorsion");
      if (givreDist) {
        const drop =
          12 *
          (hasSynergy(actor, "syn_givre_venin") && target.poison > 0 ? 1.2 : 1);
        target.atb = Math.max(0, target.atb - drop);
      }
      const drain = hasMaster(actor, "m_venin_drain");
      if (drain && totalDealt > 0) {
        applyHeal(tick, actor, totalDealt * 0.22 * drain.powerMultiplier, suddenDeathHealMult, "Siphon d'Âme", actor.id);
      }
    }

    // 6. Ultimate Triggers on Master Nodes!
    const ultPeriod = hasFlaw(actor, "f_glass") ? 2 : 3;
    const ultBonus = hasFlaw(actor, "f_fragile_blade") ? 1.3 : 1.0;

    if (actor.alive && actor.actionsTaken % ultPeriod === 0) {
      for (const m of actor.evalHero.activeMasters) {
        const def = getMasterDef(m.defId);
        if (!def) continue;
        const mult = m.powerMultiplier * ultBonus;
        let triggeredUlt = false;

        if (m.defId === "m_braise_fusion") {
          triggeredUlt = true;
          const targets = m.corruptedByFaille
            ? enemies.filter((e) => e.alive)
            : [pickTarget(actor, enemies)].filter((x): x is Combatant => Boolean(x));
          for (const t of targets) {
            applyDamage(tick, actor, t, currentPower(actor, suddenDeathMult) * 1.45 * mult, {
              fxKey: "flame-pillar",
              color: "braise",
              label: `ULTIME ${m.corruptedByFaille ? def.corruptedName : def.name}`,
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
          }
        } else if (m.defId === "m_braise_execution") {
          triggeredUlt = true;
          const t = pickTarget(actor, enemies);
          if (t) {
            t.burn += 2;
            applyDamage(tick, actor, t, currentPower(actor, suddenDeathMult) * 1.4 * mult, {
              fxKey: "fire-ring",
              color: "braise",
              label: `ULTIME ${m.corruptedByFaille ? def.corruptedName : def.name}`,
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
          }
        } else if (m.defId === "m_givre_distorsion") {
          triggeredUlt = true;
          const steal = m.corruptedByFaille ? 42 : 28;
          for (const e of enemies.filter((x) => x.alive)) {
            e.atb = Math.max(0, e.atb - steal);
            applyDamage(tick, actor, e, currentPower(actor, suddenDeathMult) * 0.72 * mult, {
              fxKey: "frost-nova",
              color: "givre",
              label: `ULTIME ${m.corruptedByFaille ? def.corruptedName : def.name} (-${steal}% ATB)`,
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
          }
        } else if (m.defId === "m_givre_lance") {
          triggeredUlt = true;
          const t = pickTarget(actor, enemies);
          if (t) {
            applyDamage(tick, actor, t, currentPower(actor, suddenDeathMult) * 1.55 * mult, {
              fxKey: "ice-shatter",
              color: "givre",
              label: `ULTIME ${m.corruptedByFaille ? def.corruptedName : def.name}`,
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
            if (m.corruptedByFaille) actor.atb = Math.min(100, actor.atb + 45);
          }
        } else if (m.defId === "m_seve_ecorce") {
          triggeredUlt = true;
          for (const a of allies.filter((x) => x.alive)) {
            applyHeal(tick, a, a.maxHp * 0.16 * mult, suddenDeathHealMult, "ULTIME Floraison", actor.id);
          }
        } else if (m.defId === "m_eclat_egide") {
          triggeredUlt = true;
          for (const a of allies.filter((x) => x.alive)) {
            const sh = Math.round(a.maxHp * 0.18 * mult);
            a.shield += sh;
            pushEvent(tick, "ultimate", `ULTIME Égide Divine : ${a.name} gagne +${sh} Bouclier !`, {
              actorId: actor.id,
              targetId: a.id,
              amount: sh,
              fxKey: "divine-shield",
              color: "eclat",
              isUltimate: true,
            });
          }
        } else if (m.defId === "m_eclat_halo") {
          triggeredUlt = true;
          for (const a of allies.filter((x) => x.alive)) {
            a.powerStacks += 0.12;
            if (m.corruptedByFaille) a.atb = Math.min(100, a.atb + 25);
          }
          const t = pickTarget(actor, enemies);
          if (t) {
            applyDamage(tick, actor, t, currentPower(actor, suddenDeathMult) * 1.15 * mult, {
              fxKey: "sunburst",
              color: "eclat",
              label: `ULTIME ${m.corruptedByFaille ? def.corruptedName : def.name}`,
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
          }
        } else if (m.defId === "m_venin_fissure") {
          triggeredUlt = true;
          for (const e of enemies.filter((x) => x.alive && x.poison > 0)) {
            const detonate = Math.round(e.maxHp * 0.065 * e.poison * mult);
            applyDamage(tick, actor, e, detonate, {
              fxKey: "curse",
              color: "venin",
              label: `ULTIME Détonation de Poison (×${e.poison})`,
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
            if (m.corruptedByFaille) {
              enemies.filter((x) => x.alive).forEach((x) => (x.poison += 1));
            }
          }
        } else if (m.defId === "m_venin_drain") {
          triggeredUlt = true;
          const targets = m.corruptedByFaille
            ? enemies.filter((e) => e.alive)
            : [pickTarget(actor, enemies)].filter((x): x is Combatant => Boolean(x));
          for (const t of targets) {
            const drainDmg = Math.max(25, Math.round(t.hp * 0.16 * mult));
            const dealt = applyDamage(tick, actor, t, drainDmg, {
              ignoreShield: m.corruptedByFaille,
              fxKey: "soul-drain",
              color: "venin",
              label: `ULTIME ${m.corruptedByFaille ? def.corruptedName : def.name}`,
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
            applyHeal(tick, actor, dealt * 0.65, suddenDeathHealMult, "Drain d'Âme", actor.id);
          }
        } else if (m.defId === "m_echo_mirage") {
          triggeredUlt = true;
          const t = pickTarget(actor, enemies);
          if (t) {
            applyDamage(tick, actor, t, currentPower(actor, suddenDeathMult) * 1.35 * mult, {
              fxKey: "dagger-flurry",
              color: "echo",
              label: "ULTIME Pluie de Lames",
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
          }
        }

        if (triggeredUlt) {
          // Team synergy on Ultimates
          if (hasSynergy(actor, "syn_braise_eclat")) {
            allies.filter((a) => a.alive).forEach((a) => (a.powerStacks += 0.12));
          }
          for (const a of allies) {
            if (a.alive && a.id !== actor.id && hasBright(a, "b_eclat_partage")) {
              a.atb = Math.min(100, a.atb + 25);
            }
          }
        }
      }
    }
  }

  const aHp = teamA.reduce((s, c) => s + (c.alive ? c.hp : 0), 0);
  const bHp = teamB.reduce((s, c) => s + (c.alive ? c.hp : 0), 0);
  const winner: "A" | "B" = aHp >= bHp ? "A" : "B";

  pushEvent(
    tick,
    "victory",
    winner === "A" ? "Victoire de l'Équipe A !" : "Victoire de l'Équipe B !",
    { fxKey: "sunburst", color: winner === "A" ? "eclat" : "venin" }
  );

  return {
    seed,
    winner,
    totalTicks: tick,
    events,
    initialSnapshots,
    finalSnapshots: makeSnapshots(all),
    teamANames: teamA.map((c) => c.name),
    teamBNames: teamB.map((c) => c.name),
  };
}
