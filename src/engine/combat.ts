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
  resistShred: number;
  powerStacks: number;
  actionsTaken: number;
  hitsTaken: number;
  parryReady: boolean;
  phoenixUsed: boolean;
  sursautUsed: boolean;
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
  enemies: Combatant[],
  rng: SeededRng
): Combatant | undefined {
  const alive = enemies.filter((e) => e.alive);
  if (!alive.length) return undefined;

  if (hasFlaw(actor, "f_chaos_aim")) {
    return rng.pick(alive);
  }

  const desired: PositionSlot = hasFlaw(actor, "f_stubborn")
    ? "front"
    : actor.focus;

  const exact = alive.find((e) => e.position === desired);
  if (exact) return exact;

  for (const pos of POS_ORDER) {
    const found = alive.find((e) => e.position === pos);
    if (found) return found;
  }
  return alive[0];
}

function currentPower(
  c: Combatant,
  enemies: Combatant[],
  suddenDeathMult: number
): number {
  let base = c.evalHero.stats.power;
  const mimic = hasMaster(c, "m_echo_mimic");
  if (mimic) {
    const topEnemyPow = Math.max(
      0,
      ...enemies.filter((e) => e.alive).map((e) => e.evalHero.stats.power)
    );
    base += topEnemyPow * (mimic.corruptedByFaille ? 0.28 : 0.15);
  }

  let p = base * (1 + c.powerStacks);
  if (hasBright(c, "b_braise_rage") && c.hp / c.maxHp < 0.6) p *= 1.25;
  if (hasSynergy(c, "syn_braise_seve") && c.hp / c.maxHp < 0.65) p *= 1.2;
  if (hasMaster(c, "m_eclat_prisme") && c.shield > 0) p *= 1.25;
  if (hasRelicTag(c, "start_poisoned")) p *= 1.15;
  return p * suddenDeathMult;
}

/**
 * Deterministic ATB Auto-Battler Engine executing ALL 24 Master Nodes,
 * 24 Bright Pixels, 14 Failles, 15 Hidden Synergies, Catalysts, and Frontline Coverage!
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
    const startHp = ev.activeFlaws.some((f) => f.defId === "f_blood_pact")
      ? Math.round(ev.stats.hp * 0.75)
      : ev.stats.hp;
    return {
      id: `${team}_${idx}_${h.id}`,
      name: h.name,
      team,
      position: h.position,
      focus: h.focus,
      evalHero: ev,
      hp: startHp,
      maxHp: ev.stats.hp,
      shield: 0,
      atb: 0,
      poison: 0,
      burn: 0,
      resistShred: 0,
      powerStacks: 0,
      actionsTaken: 0,
      hitsTaken: 0,
      parryReady: ev.activeBrights.some((b) => b.defId === "b_echo_parade"),
      phoenixUsed: false,
      sursautUsed: false,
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
    if (hasFlaw(c, "f_late_bloomer")) {
      c.atb -= 35;
      c.shield += Math.round(c.maxHp * 0.22);
    }
    if (hasRelicTag(c, "start_poisoned")) c.poison += 2;
    if (hasRelicTag(c, "start_shield") || hasBright(c, "b_eclat_bouclier")) {
      c.shield += Math.round(c.maxHp * 0.14);
    }
    if (hasMaster(c, "m_eclat_egide")) {
      for (const a of allies) a.shield += Math.round(a.maxHp * 0.1);
    }
    if (hasBright(c, "b_eclat_aura")) {
      const backAlly = allies.find((a) => a.position === "back") ?? allies[allies.length - 1];
      if (backAlly) backAlly.shield += Math.round(backAlly.maxHp * 0.1);
    }
    if (hasBright(c, "b_venin_nuage")) {
      const frontEnemy = pickTarget(c, enemies, rng);
      if (frontEnemy) frontEnemy.poison += 2;
    }
    if (hasBright(c, "b_givre_aura")) {
      for (const e of enemies) e.atb = Math.max(-20, e.atb - 15);
    }
    if (hasSynergy(c, "syn_givre_eclat")) {
      for (const a of allies) a.atb = Math.min(100, a.atb + 15);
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

    if (hasSynergy(target, "syn_givre_seve")) {
      target.atb = Math.min(100, target.atb + 10);
    }
    if (hasSynergy(target, "syn_seve_eclat")) {
      target.shield += Math.round(amount * 0.35);
    }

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
      ignoreResist?: boolean;
      isDirectAttack?: boolean;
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

    const targetAllies = target.team === "A" ? teamA : teamB;
    const targetEnemies = target.team === "A" ? teamB : teamA;

    // Dodge check (blocked if target has f_no_dodge!)
    if (
      attacker &&
      opts.allowCounter !== false &&
      !opts.isIntercepted &&
      !hasFlaw(target, "f_no_dodge")
    ) {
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
        if (hasSynergy(target, "syn_braise_echo")) target.powerStacks += 0.08;
        if (hasSynergy(target, "syn_seve_echo")) {
          applyHeal(tick, target, target.maxHp * 0.06, opts.suddenDeathHealMult, "Écorce Réactive", target.id);
        }
        if (hasSynergy(target, "syn_venin_echo")) attacker.poison += 1;

        pushEvent(tick, "trigger", `${target.name} esquive l'attaque de ${attacker.name} (+ATB) !`, {
          actorId: target.id,
          targetId: attacker.id,
          fxKey: "parry",
          color: "echo",
        });
        if (mirage?.corruptedByFaille && attacker.alive) {
          applyDamage(tick, target, attacker, currentPower(target, targetEnemies, opts.suddenDeathMult) * 0.75, {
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

    // Jugement Sombre synergy: poisoned attackers deal -15% dmg to allies of synergy holder
    let adjustedRaw = rawDmg;
    if (
      attacker &&
      attacker.poison > 0 &&
      targetAllies.some((a) => a.alive && hasSynergy(a, "syn_eclat_venin"))
    ) {
      adjustedRaw *= 0.85;
    }

    // Resist mitigation (reduced by resistShred)
    const effResist = opts.ignoreResist
      ? 0
      : Math.max(0, target.evalHero.stats.resist - target.resistShred);
    const resistFactor = 1 - effResist / (effResist + 65);
    let dmg = Math.max(4, Math.round(adjustedRaw * resistFactor));

    // Parade d'Acier
    if (target.parryReady && dmg > target.maxHp * 0.08) {
      dmg = Math.round(dmg * 0.75);
      target.parryReady = false;
      if (hasSynergy(target, "syn_seve_echo")) {
        applyHeal(tick, target, target.maxHp * 0.06, opts.suddenDeathHealMult, "Écorce Réactive", target.id);
      }
    }

    // Briseur de Rempart (+60% dmg against shield)
    let remaining = dmg;
    if (!opts.ignoreShield && target.shield > 0) {
      const shieldBonus = attacker && hasMaster(attacker, "m_braise_meteor") ? 1.6 : 1.0;
      const effectiveAgainstShield = Math.round(remaining * shieldBonus);
      const absorbed = Math.min(target.shield, effectiveAgainstShield);
      target.shield -= absorbed;
      remaining = Math.max(0, Math.round((effectiveAgainstShield - absorbed) / shieldBonus));
    }

    // Serment de Clémence Flaw: direct attacks cannot kill (leave at 1 HP!)
    if (
      attacker &&
      opts.isDirectAttack &&
      hasFlaw(attacker, "f_mercy") &&
      target.hp - remaining <= 0 &&
      target.hp > 1
    ) {
      target.hp = 1;
    } else {
      target.hp = Math.max(0, target.hp - remaining);
    }

    const hitIncrement = hasSynergy(target, "syn_eclat_echo") && opts.isIntercepted ? 2 : 1;
    target.hitsTaken += hitIncrement;
    checkFusionThreshold(target);

    if (hasFlaw(target, "f_no_dodge")) target.atb = Math.min(100, target.atb + 14);
    if (hasBright(target, "b_echo_momentum")) target.atb = Math.min(100, target.atb + 10);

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

    // Sève d'Urgence (1x emergency heal under 35% HP)
    if (
      target.alive &&
      target.hp > 0 &&
      !target.sursautUsed &&
      target.hp / target.maxHp < 0.35 &&
      hasBright(target, "b_seve_sursaut")
    ) {
      target.sursautUsed = true;
      applyHeal(tick, target, target.maxHp * 0.22, opts.suddenDeathHealMult, "Sève d'Urgence", target.id);
    }

    // Ally-hit ATB triggers
    for (const ally of targetAllies) {
      if (ally.alive && ally.id !== target.id && hasRelicTag(ally, "ally_hit_atb")) {
        ally.atb = Math.min(100, ally.atb + 10);
      }
    }

    // Execution (Corrupted Sentence Ardente)
    if (attacker && target.alive && target.hp > 0) {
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

    // Phoenix revive check before KO!
    if (target.hp <= 0 && target.alive) {
      const phoenix = hasMaster(target, "m_braise_phoenix");
      if (phoenix && !target.phoenixUsed) {
        target.phoenixUsed = true;
        const pct = phoenix.corruptedByFaille ? 0.4 : 0.25;
        target.hp = Math.round(target.maxHp * pct);
        target.powerStacks += 0.35;
        pushEvent(
          tick,
          "ultimate",
          `Cendre de Phénix ! ${target.name} renaît avec ${target.hp} PV (+35% Puissance) !`,
          {
            actorId: target.id,
            targetId: target.id,
            fxKey: "fire-ring",
            color: "braise",
            isUltimate: true,
          }
        );
        if (phoenix.corruptedByFaille) {
          for (const e of targetEnemies.filter((x) => x.alive)) {
            applyDamage(tick, target, e, currentPower(target, targetEnemies, opts.suddenDeathMult) * 0.9, {
              fxKey: "flame-pillar",
              color: "braise",
              label: "Phénix Instable",
              allowCounter: false,
              suddenDeathMult: opts.suddenDeathMult,
              suddenDeathHealMult: opts.suddenDeathHealMult,
            });
          }
        }
        return dmg;
      }

      // KO!
      target.alive = false;
      target.atb = 0;
      pushEvent(tick, "ko", `${target.name} tombe au combat !`, {
        actorId: attacker?.id,
        targetId: target.id,
        fxKey: "dark-explosion",
        color: "faille",
      });

      // On-KO triggers: Ivresse du Bûcher (attacking team) & Serment Fraternel (target's allies)
      for (const e of targetEnemies.filter((x) => x.alive && hasBright(x, "b_braise_ko"))) {
        e.atb = Math.min(100, e.atb + 35);
        e.powerStacks += 0.15;
      }
      for (const a of targetAllies.filter((x) => x.alive)) {
        const pacte = hasMaster(a, "m_eclat_pacte");
        if (pacte) {
          a.powerStacks += 0.35;
          a.shield += Math.round(a.maxHp * 0.25);
          if (pacte.corruptedByFaille) {
            for (const foe of targetEnemies.filter((x) => x.alive)) {
              applyDamage(tick, a, foe, currentPower(a, targetEnemies, opts.suddenDeathMult) * 0.85, {
                fxKey: "sunburst",
                color: "eclat",
                label: "Serment Vengeur",
                isUltimate: true,
                allowCounter: false,
                suddenDeathMult: opts.suddenDeathMult,
                suddenDeathHealMult: opts.suddenDeathHealMult,
              });
            }
          }
        }
      }
      return dmg;
    }

    // Reactive counter-triggers on living target
    if (attacker && attacker.alive && target.alive && opts.allowCounter !== false) {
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
          for (const e of targetEnemies.filter((x) => x.alive)) {
            applyDamage(
              tick,
              target,
              e,
              currentPower(target, targetEnemies, opts.suddenDeathMult) * 0.65 * ronces.powerMultiplier,
              {
                fxKey: "thorns",
                color: "seve",
                label: "ULTIME Tempête d'Épines",
                isUltimate: true,
                allowCounter: false,
                suddenDeathMult: opts.suddenDeathMult,
                suddenDeathHealMult: opts.suddenDeathHealMult,
              }
            );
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

      const egide = hasMaster(target, "m_eclat_egide");
      if (egide?.corruptedByFaille) {
        const injuredAlly = targetAllies
          .filter((a) => a.alive && a.id !== target.id)
          .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (injuredAlly) {
          applyHeal(tick, injuredAlly, dmg * 0.4, opts.suddenDeathHealMult, "Égide Martyre", target.id);
        }
      }

      if (opts.isIntercepted && hasBright(target, "b_echo_arc")) {
        applyDamage(tick, target, attacker, currentPower(target, targetEnemies, opts.suddenDeathMult) * 0.45, {
          fxKey: "spark-arc",
          color: "echo",
          label: "Arc Réflexe",
          allowCounter: false,
          suddenDeathMult: opts.suddenDeathMult,
          suddenDeathHealMult: opts.suddenDeathHealMult,
        });
      }

      const riposte = hasMaster(target, "m_echo_riposte");
      if (riposte) {
        const threshold = riposte.corruptedByFaille ? 2 : 3;
        if (target.hitsTaken > 0 && target.hitsTaken % threshold === 0) {
          if (hasSynergy(target, "syn_braise_echo")) target.powerStacks += 0.08;
          if (hasSynergy(target, "syn_venin_echo")) attacker.poison += 1;
          const mult = (riposte.corruptedByFaille ? 1.15 : 0.8) * riposte.powerMultiplier;
          if (target.hitsTaken % 4 === 0) {
            for (const e of targetEnemies.filter((x) => x.alive)) {
              applyDamage(tick, target, e, currentPower(target, targetEnemies, opts.suddenDeathMult) * mult, {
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
            applyDamage(tick, target, attacker, currentPower(target, targetEnemies, opts.suddenDeathMult) * mult, {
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

    living.sort((a, b) => b.atb - a.atb || b.evalHero.stats.speed - a.evalHero.stats.speed);
    const actor = living[0];
    if (!actor || !actor.alive) break;

    actor.atb = Math.max(0, actor.atb - 100);
    actor.actionsTaken += 1;
    if (hasBright(actor, "b_echo_parade")) actor.parryReady = true;

    const allies = actor.team === "A" ? teamA : teamB;
    const enemies = actor.team === "A" ? teamB : teamA;

    // Sablier d'Hiver on enemy team gains +8% ATB whenever actor takes a turn
    for (const e of enemies.filter((x) => x.alive && hasMaster(x, "m_givre_chrono"))) {
      e.atb = Math.min(100, e.atb + 8);
    }

    // Source Purificatrice cleanses before DoTs tick!
    const purge = hasMaster(actor, "m_seve_purge");
    if (purge && (actor.poison > 0 || actor.burn > 0)) {
      actor.poison = Math.max(0, actor.poison - 1);
      actor.burn = Math.max(0, actor.burn - 1);
      applyHeal(tick, actor, actor.maxHp * 0.08 * purge.powerMultiplier, suddenDeathHealMult, "Source Purificatrice", actor.id);
    }

    // 1. Start-of-turn DoTs
    const dotResist = hasBright(actor, "b_seve_antidote") ? 0.6 : 1.0;
    if (actor.poison > 0 && actor.alive) {
      const pDmg = Math.round(actor.maxHp * 0.032 * actor.poison * suddenDeathMult * dotResist);
      applyDamage(tick, null, actor, pDmg, {
        ignoreShield: true,
        fxKey: "poison-cloud",
        color: "venin",
        label: `Poison (×${actor.poison})`,
        allowCounter: false,
        suddenDeathMult,
        suddenDeathHealMult,
      });
      for (const e of enemies.filter((x) => x.alive && hasSynergy(x, "syn_seve_venin"))) {
        applyHeal(tick, e, e.maxHp * 0.04, suddenDeathHealMult, "Alchimie Symbiotique", e.id);
      }
      if (!actor.alive) continue;
    }

    if (actor.burn > 0 && actor.alive) {
      const bDmg = Math.round(actor.maxHp * 0.03 * actor.burn * suddenDeathMult * dotResist);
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

    // 2. Start-of-turn sustain / growth / support
    const ecorce = hasMaster(actor, "m_seve_ecorce");
    if (ecorce) {
      applyHeal(tick, actor, actor.maxHp * 0.07 * ecorce.powerMultiplier, suddenDeathHealMult, "Écorce Tardive", actor.id);
    }
    const colosse = hasMaster(actor, "m_seve_colosse");
    if (colosse) {
      const grow = Math.round(actor.maxHp * 0.05);
      actor.maxHp += grow;
      actor.hp = Math.min(actor.maxHp, actor.hp + grow);
    }
    if (hasBright(actor, "b_seve_vital")) {
      applyHeal(tick, actor, actor.maxHp * 0.04, suddenDeathHealMult, "Pousse Tenace", actor.id);
    }
    if (hasBright(actor, "b_eclat_soin") && actor.actionsTaken % 2 === 0) {
      const injured = allies
        .filter((a) => a.alive)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (injured) {
        applyHeal(tick, injured, injured.maxHp * 0.08, suddenDeathHealMult, "Rayon Bienveillant", actor.id);
      }
    }
    const halo = hasMaster(actor, "m_eclat_halo");
    if (halo) {
      const slowest = allies
        .filter((a) => a.alive && a.id !== actor.id)
        .sort((a, b) => a.atb - b.atb)[0];
      if (slowest) slowest.atb = Math.min(100, slowest.atb + 12);
    }
    if (hasFlaw(actor, "f_pacifist")) {
      actor.shield += Math.round(actor.maxHp * 0.1);
    }

    // 3. Target & Frontline Coverage
    const target = pickTarget(actor, enemies, rng);
    if (!target) break;

    const frontEnemy = enemies.find((e) => e.alive && e.position === "front");
    let interceptPct = 0;
    if (frontEnemy && frontEnemy.id !== target.id && !hasFlaw(actor, "f_chaos_aim")) {
      const baseCov = target.position === "mid" ? 25 : 45;
      const bonusCov =
        frontEnemy.evalHero.stats.interceptionBonus +
        (hasMaster(frontEnemy, "m_eclat_prisme") && frontEnemy.shield > 0 ? 15 : 0);
      const totalCov = Math.min(82, baseCov + bonusCov);
      const effectiveCov = totalCov * (1 - actor.evalHero.stats.percee / 100);
      interceptPct = Math.max(0, Math.min(0.82, effectiveCov / 100));
    }

    // 4. Base Attack Damage
    let baseDmg = currentPower(actor, enemies, suddenDeathMult) * (0.95 + rng.next() * 0.12);
    if (hasFlaw(actor, "f_fragile_blade")) baseDmg *= 0.75;
    if (hasFlaw(actor, "f_pacifist")) baseDmg *= 0.5;
    if (hasFlaw(actor, "f_stubborn") && target.position === "front") baseDmg *= 1.28;
    if (hasMaster(actor, "m_braise_execution") && target.hp / target.maxHp < 0.5) baseDmg *= 1.45;
    if (hasMaster(actor, "m_sig_blade") && target.hp / target.maxHp < 0.65) baseDmg *= 1.25;
    if (hasMaster(actor, "m_givre_crystal") && target.atb < 40) baseDmg *= 1.35;
    if (hasBright(actor, "b_givre_froid") && actor.evalHero.stats.speed > target.evalHero.stats.speed) {
      baseDmg *= 1.18;
    }
    if (hasBright(actor, "b_venin_toxic") && (target.poison > 0 || target.burn > 0)) {
      baseDmg *= 1.25;
    }
    if (hasRelicTag(actor, "crit_surge") && actor.actionsTaken % 3 === 0) baseDmg *= 1.25;

    if (hasFlaw(actor, "f_overheat")) {
      actor.hp = Math.max(1, actor.hp - Math.round(actor.maxHp * 0.05));
      checkFusionThreshold(actor);
    }

    const mainFx =
      actor.evalHero.dominantColor === "braise"
        ? "heavy-cleave"
        : actor.evalHero.dominantColor === "givre"
        ? "ice-lance"
        : actor.evalHero.dominantColor === "venin"
        ? "void-orb"
        : "sword-slash";

    const strikeOnce = (dmgVal: number, labelPrefix?: string): number => {
      let dealt = 0;
      if (interceptPct > 0.02 && frontEnemy && frontEnemy.alive && target.alive) {
        dealt += applyDamage(tick, actor, frontEnemy, dmgVal * interceptPct, {
          fxKey: "shield-block",
          color: "eclat",
          label: `${frontEnemy.name} intercepte (${Math.round(interceptPct * 100)}%) pour ${target.name}`,
          isIntercepted: true,
          isDirectAttack: true,
          suddenDeathMult,
          suddenDeathHealMult,
        });
        if (target.alive) {
          dealt += applyDamage(tick, actor, target, dmgVal * (1 - interceptPct), {
            fxKey: mainFx,
            color: actor.evalHero.dominantColor,
            label: labelPrefix ?? `${actor.name} perce vers ${target.name}`,
            isDirectAttack: true,
            suddenDeathMult,
            suddenDeathHealMult,
          });
        }
      } else if (target.alive) {
        dealt += applyDamage(tick, actor, target, dmgVal, {
          fxKey: mainFx,
          color: actor.evalHero.dominantColor,
          label: labelPrefix,
          isDirectAttack: true,
          suddenDeathMult,
          suddenDeathHealMult,
        });
      }
      return dealt;
    };

    let totalDealt = strikeOnce(baseDmg);

    // SIGNATURE (Marteau/Hache) Foudre du Tonnerre: chain lightning bounce on another enemy!
    const mjolnir = hasMaster(actor, "m_sig_mjolnir");
    if (mjolnir && actor.alive) {
      const otherEnemy = enemies.find((e) => e.alive && e.id !== target.id);
      if (otherEnemy) {
        totalDealt += applyDamage(
          tick,
          actor,
          otherEnemy,
          baseDmg * 0.4 * mjolnir.powerMultiplier,
          {
            fxKey: "spark-arc",
            color: "echo",
            label: "Foudre du Tonnerre (rebond)",
            allowCounter: false,
            suddenDeathMult,
            suddenDeathHealMult,
          }
        );
      }
    }

    // Lame Dédoublée double strike chance!
    const dbl = hasMaster(actor, "m_echo_double");
    if (dbl && actor.alive && target.alive && rng.chance(dbl.corruptedByFaille ? 0.5 : 0.32)) {
      totalDealt += strikeOnce(baseDmg * 0.6, "Lame Dédoublée");
      if (dbl.corruptedByFaille) actor.atb = Math.min(100, actor.atb + 15);
    }

    // 5. On-hit passive effects
    if (target.alive && actor.alive) {
      if (hasBright(actor, "b_braise_etincelle") || hasMaster(actor, "m_braise_meteor")) {
        target.burn += 1;
        if (hasSynergy(actor, "syn_braise_venin") && target.poison > 0) target.poison += 1;
      }
      const veninMaster = hasMaster(actor, "m_venin_fissure");
      if (veninMaster) target.poison += veninMaster.corruptedByFaille ? 3 : 2;
      if (hasMaster(actor, "m_venin_malediction")) {
        target.resistShred += 6;
        target.poison += 1;
      }
      if (hasMaster(actor, "m_venin_transfert") && (actor.poison > 0 || actor.burn > 0)) {
        target.poison += Math.min(2, actor.poison);
        target.burn += Math.min(2, actor.burn);
      }
      if (hasBright(actor, "b_venin_ombre") && target.position !== "front") target.poison += 1;

      const givreDist = hasMaster(actor, "m_givre_distorsion");
      if (givreDist) {
        const drop = 12 * (hasSynergy(actor, "syn_givre_venin") && target.poison > 0 ? 1.25 : 1);
        target.atb = Math.max(0, target.atb - drop);
      }
      if (hasSynergy(actor, "syn_braise_givre") && target.burn > 0) {
        target.atb = Math.max(0, target.atb - 15);
      }

      const drain = hasMaster(actor, "m_venin_drain");
      const vampPct =
        (drain ? 0.22 * drain.powerMultiplier : 0) +
        (hasBright(actor, "b_venin_vamp") ? 0.14 : 0);
      if (vampPct > 0 && totalDealt > 0) {
        applyHeal(tick, actor, totalDealt * vampPct, suddenDeathHealMult, "Vol de Vie", actor.id);
      }
    }

    // 6. Ultimate Triggers on Master Nodes!
    const ultPeriod = hasFlaw(actor, "f_glass") ? 2 : 3;
    const ultBonus =
      (hasFlaw(actor, "f_fragile_blade") ? 1.3 : 1.0) *
      (hasFlaw(actor, "f_heavy_ult") ? 1.45 : 1.0);

    if (actor.alive && actor.actionsTaken % ultPeriod === 0) {
      let anyUltFired = false;

      for (const m of actor.evalHero.activeMasters) {
        const def = getMasterDef(m.defId);
        if (!def) continue;
        const mult = m.powerMultiplier * ultBonus;
        let triggeredUlt = false;

        if (m.defId === "m_braise_fusion") {
          triggeredUlt = true;
          const targets = m.corruptedByFaille
            ? enemies.filter((e) => e.alive)
            : [pickTarget(actor, enemies, rng)].filter((x): x is Combatant => Boolean(x));
          for (const t of targets) {
            applyDamage(tick, actor, t, currentPower(actor, enemies, suddenDeathMult) * 1.45 * mult, {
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
          const t = pickTarget(actor, enemies, rng);
          if (t) {
            t.burn += 2;
            applyDamage(tick, actor, t, currentPower(actor, enemies, suddenDeathMult) * 1.4 * mult, {
              fxKey: "fire-ring",
              color: "braise",
              label: `ULTIME ${m.corruptedByFaille ? def.corruptedName : def.name}`,
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
          }
        } else if (m.defId === "m_braise_meteor") {
          triggeredUlt = true;
          const targets = m.corruptedByFaille
            ? enemies.filter((e) => e.alive)
            : [pickTarget(actor, enemies, rng)].filter((x): x is Combatant => Boolean(x));
          for (const t of targets) {
            const broke = t.shield > 0;
            t.shield = 0;
            if (broke || m.corruptedByFaille) t.burn += 2;
            applyDamage(tick, actor, t, currentPower(actor, enemies, suddenDeathMult) * 1.3 * mult, {
              fxKey: "heavy-cleave",
              color: "braise",
              label: `ULTIME ${m.corruptedByFaille ? def.corruptedName : def.name}`,
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
          }
        } else if (m.defId === "m_braise_phoenix") {
          triggeredUlt = true;
          for (const e of enemies.filter((x) => x.alive)) {
            e.burn += 2;
            applyDamage(tick, actor, e, currentPower(actor, enemies, suddenDeathMult) * 0.8 * mult, {
              fxKey: "fire-ring",
              color: "braise",
              label: "ULTIME Souffle de Phénix",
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
            applyDamage(tick, actor, e, currentPower(actor, enemies, suddenDeathMult) * 0.72 * mult, {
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
          const t = pickTarget(actor, enemies, rng);
          if (t) {
            applyDamage(tick, actor, t, currentPower(actor, enemies, suddenDeathMult) * 1.55 * mult, {
              fxKey: "ice-shatter",
              color: "givre",
              label: `ULTIME ${m.corruptedByFaille ? def.corruptedName : def.name}`,
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
            if (m.corruptedByFaille) actor.atb = Math.min(100, actor.atb + 45);
          }
        } else if (m.defId === "m_givre_chrono") {
          triggeredUlt = true;
          const boost = m.corruptedByFaille ? 45 : 30;
          for (const a of allies.filter((x) => x.alive)) {
            a.atb = Math.min(100, a.atb + boost);
          }
          if (m.corruptedByFaille) {
            const fastest = enemies.filter((x) => x.alive).sort((a, b) => b.atb - a.atb)[0];
            if (fastest) fastest.atb = Math.max(0, fastest.atb - 20);
          }
          pushEvent(tick, "ultimate", `ULTIME ${m.corruptedByFaille ? def.corruptedName : def.name} : +${boost}% ATB à toute l'équipe !`, {
            actorId: actor.id,
            targetId: actor.id,
            fxKey: "frost-nova",
            color: "givre",
            isUltimate: true,
          });
        } else if (m.defId === "m_givre_crystal") {
          triggeredUlt = true;
          const t = pickTarget(actor, enemies, rng);
          if (t) {
            const bonus = m.corruptedByFaille && t.atb < 50 ? 1.85 : 1.25;
            t.atb = 0;
            applyDamage(tick, actor, t, currentPower(actor, enemies, suddenDeathMult) * bonus * mult, {
              fxKey: "ice-lance",
              color: "givre",
              label: `ULTIME ${m.corruptedByFaille ? def.corruptedName : def.name} (ATB→0%)`,
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
          }
        } else if (m.defId === "m_seve_ecorce") {
          triggeredUlt = true;
          for (const a of allies.filter((x) => x.alive)) {
            applyHeal(tick, a, a.maxHp * 0.16 * mult, suddenDeathHealMult, "ULTIME Floraison", actor.id);
          }
        } else if (m.defId === "m_seve_colosse") {
          triggeredUlt = true;
          const t = pickTarget(actor, enemies, rng);
          if (t) {
            const pct = m.corruptedByFaille ? 0.24 : 0.16;
            applyDamage(tick, actor, t, actor.maxHp * pct * mult, {
              fxKey: "healing-bloom",
              color: "seve",
              label: `ULTIME ${m.corruptedByFaille ? def.corruptedName : def.name}`,
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
          }
        } else if (m.defId === "m_seve_purge") {
          triggeredUlt = true;
          let transferred = 0;
          for (const a of allies.filter((x) => x.alive)) {
            transferred += a.poison + a.burn;
            a.poison = 0;
            a.burn = 0;
            applyHeal(tick, a, a.maxHp * 0.13 * mult, suddenDeathHealMult, "ULTIME Purge Sylvestre", actor.id);
          }
          if (m.corruptedByFaille && transferred > 0) {
            const foe = pickTarget(actor, enemies, rng);
            if (foe) foe.poison += Math.min(4, transferred);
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
          const t = pickTarget(actor, enemies, rng);
          if (t) {
            applyDamage(tick, actor, t, currentPower(actor, enemies, suddenDeathMult) * 1.15 * mult, {
              fxKey: "sunburst",
              color: "eclat",
              label: `ULTIME ${m.corruptedByFaille ? def.corruptedName : def.name}`,
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
          }
        } else if (m.defId === "m_eclat_pacte") {
          triggeredUlt = true;
          const topAlly = allies
            .filter((a) => a.alive)
            .sort((a, b) => b.evalHero.stats.power - a.evalHero.stats.power)[0];
          if (topAlly) topAlly.powerStacks += 0.18;
          const t = pickTarget(actor, enemies, rng);
          if (t) {
            applyDamage(tick, actor, t, currentPower(actor, enemies, suddenDeathMult) * 1.1 * mult, {
              fxKey: "sunburst",
              color: "eclat",
              label: "ULTIME Bénédiction",
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
          }
        } else if (m.defId === "m_eclat_prisme") {
          triggeredUlt = true;
          const shBonus = Math.round(actor.shield * (m.corruptedByFaille ? 1.5 : 1.0));
          const targets = m.corruptedByFaille
            ? enemies.filter((e) => e.alive)
            : [pickTarget(actor, enemies, rng)].filter((x): x is Combatant => Boolean(x));
          for (const t of targets) {
            applyDamage(
              tick,
              actor,
              t,
              (currentPower(actor, enemies, suddenDeathMult) * 0.9 + shBonus) * mult,
              {
                fxKey: "divine-shield",
                color: "eclat",
                label: `ULTIME ${m.corruptedByFaille ? def.corruptedName : def.name}`,
                isUltimate: true,
                suddenDeathMult,
                suddenDeathHealMult,
              }
            );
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
            : [pickTarget(actor, enemies, rng)].filter((x): x is Combatant => Boolean(x));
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
        } else if (m.defId === "m_venin_malediction") {
          triggeredUlt = true;
          const t = pickTarget(actor, enemies, rng);
          if (t) {
            const bonus = t.poison >= 3 ? 2.0 : 1.15;
            applyDamage(tick, actor, t, currentPower(actor, enemies, suddenDeathMult) * bonus * mult, {
              ignoreResist: m.corruptedByFaille,
              fxKey: "void-orb",
              color: "venin",
              label: `ULTIME ${m.corruptedByFaille ? def.corruptedName : def.name}`,
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
            if (m.corruptedByFaille) {
              enemies.filter((x) => x.alive).forEach((x) => (x.poison += 2));
            }
          }
        } else if (m.defId === "m_venin_transfert") {
          triggeredUlt = true;
          const pCount = actor.poison;
          const bCount = actor.burn;
          actor.poison = 0;
          actor.burn = 0;
          const targets = m.corruptedByFaille
            ? enemies.filter((e) => e.alive)
            : [pickTarget(actor, enemies, rng)].filter((x): x is Combatant => Boolean(x));
          for (const t of targets) {
            t.poison += Math.max(1, pCount);
            t.burn += bCount;
            applyDamage(tick, actor, t, currentPower(actor, enemies, suddenDeathMult) * 1.1 * mult, {
              fxKey: "dark-explosion",
              color: "venin",
              label: `ULTIME ${m.corruptedByFaille ? def.corruptedName : def.name}`,
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
          }
          if (m.corruptedByFaille) {
            applyHeal(tick, actor, actor.maxHp * 0.12, suddenDeathHealMult, "Contagion Pure", actor.id);
          }
        } else if (m.defId === "m_echo_mirage") {
          triggeredUlt = true;
          const t = pickTarget(actor, enemies, rng);
          if (t) {
            applyDamage(tick, actor, t, currentPower(actor, enemies, suddenDeathMult) * 1.35 * mult, {
              fxKey: "dagger-flurry",
              color: "echo",
              label: "ULTIME Pluie de Lames",
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
          }
        } else if (m.defId === "m_echo_double") {
          triggeredUlt = true;
          const aliveEnemies = enemies.filter((x) => x.alive);
          const targets = aliveEnemies.slice(0, 2);
          for (const t of targets) {
            applyDamage(tick, actor, t, currentPower(actor, enemies, suddenDeathMult) * 1.05 * mult, {
              fxKey: "sword-slash",
              color: "echo",
              label: "ULTIME Double Entaille",
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
          }
        } else if (m.defId === "m_echo_mimic") {
          triggeredUlt = true;
          const fastest = enemies.filter((x) => x.alive).sort((a, b) => b.atb - a.atb)[0];
          if (fastest) {
            if (m.corruptedByFaille) fastest.atb = Math.max(0, fastest.atb - 20);
            applyDamage(tick, actor, fastest, currentPower(actor, enemies, suddenDeathMult) * 1.3 * mult, {
              fxKey: "spark-arc",
              color: "echo",
              label: `ULTIME ${m.corruptedByFaille ? def.corruptedName : def.name}`,
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
          }
        } else if (m.defId === "m_sig_blade") {
          triggeredUlt = true;
          const t = pickTarget(actor, enemies, rng);
          if (t) {
            if (m.corruptedByFaille) {
              t.atb = Math.max(0, t.atb - 30);
              actor.atb = Math.min(100, actor.atb + 30);
            }
            applyDamage(tick, actor, t, currentPower(actor, enemies, suddenDeathMult) * 1.55 * mult, {
              ignoreResist: true,
              ignoreShield: m.corruptedByFaille,
              fxKey: "crit-hit",
              color: "braise",
              label: `ULTIME SIGNATURE ${m.corruptedByFaille ? def.corruptedName : def.name}`,
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
          }
        } else if (m.defId === "m_sig_orb") {
          triggeredUlt = true;
          const steal = m.corruptedByFaille ? 45 : 30;
          const shPct = m.corruptedByFaille ? 0.24 : 0.14;
          for (const e of enemies.filter((x) => x.alive)) {
            e.atb = Math.max(0, e.atb - steal);
            applyDamage(tick, actor, e, currentPower(actor, enemies, suddenDeathMult) * 0.72 * mult, {
              fxKey: "frost-nova",
              color: "givre",
              label: `ULTIME SIGNATURE ${m.corruptedByFaille ? def.corruptedName : def.name}`,
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
          }
          for (const a of allies.filter((x) => x.alive)) {
            a.shield += Math.round(a.maxHp * shPct * mult);
          }
        } else if (m.defId === "m_sig_grimoire") {
          triggeredUlt = true;
          const runeScale = 1 + Math.min(8, actor.actionsTaken) * 0.14;
          for (const e of enemies.filter((x) => x.alive)) {
            if (m.corruptedByFaille) e.poison += 1;
            applyDamage(tick, actor, e, currentPower(actor, enemies, suddenDeathMult) * 0.9 * runeScale * mult, {
              fxKey: "dark-explosion",
              color: "venin",
              label: `ULTIME SIGNATURE ${m.corruptedByFaille ? def.corruptedName : def.name}`,
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
          }
        } else if (m.defId === "m_sig_mjolnir") {
          triggeredUlt = true;
          for (const e of enemies.filter((x) => x.alive)) {
            if (m.corruptedByFaille) e.atb = Math.max(0, e.atb - 25);
            applyDamage(tick, actor, e, currentPower(actor, enemies, suddenDeathMult) * 1.15 * mult, {
              fxKey: "lightning-strike",
              color: "echo",
              label: `ULTIME SIGNATURE ${m.corruptedByFaille ? def.corruptedName : def.name}`,
              isUltimate: true,
              suddenDeathMult,
              suddenDeathHealMult,
            });
          }
        }

        if (triggeredUlt) {
          anyUltFired = true;
          if (hasSynergy(actor, "syn_braise_eclat")) {
            allies.filter((a) => a.alive).forEach((a) => (a.powerStacks += 0.12));
          }
          for (const a of allies) {
            if (a.alive && a.id !== actor.id && hasBright(a, "b_eclat_partage")) {
              a.atb = Math.min(100, a.atb + 25);
            }
          }
          // SIGNATURE Singularité Orbitale on enemy team gains +15% ATB!
          for (const foe of enemies) {
            if (foe.alive && hasMaster(foe, "m_sig_orb")) {
              foe.atb = Math.min(100, foe.atb + 15);
            }
          }
        }
      }

      if (anyUltFired && hasFlaw(actor, "f_heavy_ult")) {
        actor.atb = Math.max(-25, actor.atb - 25);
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
