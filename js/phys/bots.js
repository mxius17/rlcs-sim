/*
 * RLBots - bots for RLPhys that play only through controller inputs (throttle, steer, pitch, yaw, roll, jump, boost,
 * powerslide), like a player with a pad. Game coordinates: x across, y along (blue attacks +y), z up.
 * Air controls (measured on RocketSim): pitch +1 lifts the nose, yaw +1 turns the nose toward the car's right vector,
 * roll +1 drops the right side.
 */
(function (global) {
  'use strict';
  const G = 650, BR = 92.75, GOAL_Y = 5120, MAXV = 2300;
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = (a) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); // (hypot does the same many times slower, and this is asked for all the time)
  const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const flat = (a) => [a[0], a[1], 0];
  const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  // a dodge as it really goes (measured on the engine): the car levels off ~70 above the ground, and the push grows with speed
  // to the side (520 to 890) and most of all backwards (490 to 1220); ahead it is ~530 up to top speed
  const flipZ = (t) => t < 0.1 ? 17 + 310 * t : t < 0.2 ? 48 + 270 * (t - 0.1) : t < 0.3 ? 75 + 110 * (t - 0.2) : 86;
  const flipPush = (fx, rx, sp) => { const n = Math.hypot(fx, rx) || 1; fx /= n; rx /= n; return [fx > 0 ? fx * 530 : fx * 490 * (1 + 0.75 * sp / 1000), rx * 520 * (1 + 0.35 * sp / 1000)]; };
  /** Height of the car (origin) t seconds into a jump held 0.2 s (RocketSim's jump constants), with an optional second jump at 0.25 s. */
  const jumpZ = (t, dbl) => {
    if (t <= 0.2) return 17 + 291.7 * t + 404 * t * t;
    if (!dbl || t <= 0.25) { const u = t - 0.2; return 91.5 + 453 * u - 325 * u * u; }
    const u = t - 0.25; return 113.3 + 712 * u - 325 * u * u;
  };
  /** How long a jump (single, else double) takes to get the car's roof to a ball centred at height h; Infinity if no
   *  jump gets there (the keeper then flies, or cuts it off). */
  const tUp = (h) => {
    const zc = h - P.kReach; if (zc <= 17) return 0;
    const dbl = zc > 230;
    for (let t = 0.02; t <= 1.2; t += 0.02) if (jumpZ(t, dbl) >= zc) return t;
    return Infinity;
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  /** Play-style parameters (tuned against replay statistics by physics/validate/tune.js). */
  const P = {
    upBias: 0.3, upDeep: 1500, upSup: 900, upBack: 1100, visGain: 0.45, roofHold: 0.11, wallUp: 0.8, wuBoost: 18, wuX: 1900, wuOpp: 1000, wuTurn: 25, wuNear: 450, ceilNear: 300, wallTake: 1, wtOpp: 700, wuPush: 2000, wuFwd: 0.75, wuLead: 40, ceil: 1, ceilChance: 0.8, ceilBoost: 14, ceilHelp: 2, ceilOff: 200, ceilNeed: 900, ceilEarly: 1.5, ceilCone: 0.8, ceilMin: 0.3, ceilFlipT: 0.1, fallFlipT: 0.3, thCeil: 30, ceilVk: 0.85, ceilKeep: 22, wuSave: 100, ceilOpp: 1200, ceilFall: 1.1, ceilV: 1500, ceilZ: 1300, ceilX: 2000, ceilVy: 700, ceilBack: 1100, ceilHold: 0.75,
    passLook: 0.85, passGain: 0.1, passFree: 600, thDeep: 0, passDirect: 0, passFrom: 2200, passHome: 1, passRun: 1, passSlow: 1100, passZ: 260, passWait: 0.6,
    homeBrake: 2600, rtBall: 1500, rtIn: 1800, rtBack: 1, svAcc: 1400, svReach: 160, svWide: 3, svBlock: 0.9, svFront: -10, guard: 3, gdDepth: 90, gdBackD: 700, gdSlack: 0.1, gdBrake: 2600, gdJumpZ: 125, gdFirst: 250, gdHold: 1,
    pm: 1, pmLane: 0.1, pmPlan: 0.05, pmVal: 1500, pmMin: 0.15, pmGoal: 0.9, pmDare: 0.45, pmOver: 0.9,
    wallCarry: 1.2, wcX: 2600, wcBoost: 12, wcOpp: 400, wcNear: 1800, wcKeep: 2.2, wcIn: 1500, wcFwd: 0, wcLead: 160, wcUp: 130,
    wallAir: 0.6, waBoost: 20, waOpp: 420, waOut: 650, waFwd: 80, waUp: 120, waJump: 0.16, waPush: 0.6, waT: 0.3,
    gpinch: 0.8, gpClose: 1000, gpLine: 0.85, gpLead: 0.55, gpD: 235, gpHold: 0.12, gpNose: 0.5, gpDown: -0.12, gpSq: 1500, gpTurn: 25,
    wave: 1, waveNose: 0.3, waveH: 24, waveBall: 1100, waveWay: 0.5, waveMax: 1950, dbPop: 0.42, popOpp: 650, popBoost: 26, hpPitch: 1, hpNose: 0.75, hpT: 0.3, hpFwd: 30, dtap: 0.8, dtCover: 330, dtD: 2800, dtZ: 750, dtV: 2600, dtTurn: 30,
    pinch: 0.9, pnMaxD: 8500, pnBehind: 40, pnJump: 0.24, pnFlip: 0.13, pnWall: 260, pnX: 3780, pnSq: 900, pnMax: 5600, pnTurn: 38,
    flickWays: 1, flNear: 200, dbFar: 9800, fsGap: 145, fsWh: 0.5, shK: 1, shFar: 8200, shLeft: 6400, shOn: 3400, shRel: 720, shEnd: 280, shMeet: 140, shLose: 460, shHit: 300, shNear: 340, shC: 0.85, shWait: 0.12, shPlan: 0.7, shSwap: 1.1, shLow: 215, flLead: 650, flLine: 0.25, flCalm: 170, flFast: 1250, flLast: 2700, flRun: 6000, flRunV: 1900, dbLead: 14, dbGo: 1500, flQuick: 0.55, flRush: 1, flLevel: 0.93, flWait: 0.3, flGap: 149, flRise: 40, flMore: 16, flFar: 0.4, flShot: 4900, flShotA: 0.4, flShotV: 450, flShotR: 600, gapTurn: 500, dbSide: 105, dbSlip: 58, dbSlipT: 0.5, bkK: 0.8, bkTurn: 42, bkTime: 3, bkOut: 0.842, muIn: 330, frF: 0.93, frW: 60, frB: 210, frD: 178, frAl: -2, frG: 215, frN: 0.12, dbEasy: 1.18, pogo: 0.7, chCut: 1, evK: 0.12, hpBst: 28, hpOpp: 720, muK: 0.16, stK: 0.14, cabK: 0.55, turtleK: 0.7,  flNew: 0.84, rsNew: 0.85, rsChain: 0.8, crNew: 0.42, aerInv: 0.3, dashAll: 1, softK: 0.16, softZ: 142, f8Jump: 0.2, f8Turn: 0.9, f8Max: 0.95, lfHold: 0.42, heli: 0.2, heliRate: 1.5, tornado: 0.7, toRate: 6.2,
    airRoll: 0.6, rollRate: 4.6, rollOff: 0.4, breezi: 0.35,
    carryClimb: 380, carryZ: 950,
    fsCone: 0.9, thFlip: 20, thFlipV: 2350,
    drib: 1, dbChance: 1, dbOpp: 540, dbMaxT: 5, dbSpeed: 1800, dbHold: 0, dbSoft: 1900, dbFlickD: 900, dbRange: 4600, dbMinGoal: 1900,
    rsReal: 1, rsAxle: 0.09, rsLastD: 150, rsPressV: 260, capLast: 800, rsTurnV: 4.5, rsPress: 70, rsSlack: 26, rsPrep: 1.5, rsNose: 168, rsSwing: 0.22, rsRoom: 222, rsAway: 120, rsPop: 230, rsIn1: 170,
    cfReal: 1, cfZ: 1000, cfUpF: 0.25, cfF: 0.6, cfD: 148, cfKp: 5, cfKd: 3.5, cfPush: 60, cfPushUp: 220, cfDot: 0.75, cfMinZ: 650,
    rfTurn: 0.25, rfLd: 0.12, rfSt: 120, rfLd2: 0.12, rfV: 700, rfTh: 35, rfBst: 30,
    mindOn: 1, mindMany: 6, mindNear: 360, mindMust: 2300, mindLate: 0.7, mindFl: 0.8, mindAir: 0.8, mindRs: 0.6, mindGd: 6800,
    capAir: 1, capCone: 0.84, capCoast: 90, capHit: 60, capRoof: 0, capSoft: 2600,
    touch: 1, thAirZ: 290, thPlain: 14, thSave: 30, thShotD: 4600, thAir: 9, thPass1: 8, thFlickDeg: 34, thPower: 0.17, thFlickV: 1950, thMax: 4300, thAway: 0.65, thGive: 1.7, thAcross: 3200, thPass: 28, thCover: 0, thFree: 500, thPassZ: 430, thBoard: 15,
    supportBack: 2200, supportSide: 1300, centre: 1, centreY: 2200, centreX: 2000, centreSlope: 0.6, centreMate: 4500, centreMateX: 2200, centreMateGap: 1500, centreZ: 250, centreLead: 0.8, centreMinD: 1200, centreMaxD: 3200, centreMaxX: 1800, supportOff: 1, supportOffY: 2600, supportOffX: 700, rcv: 1, rcvMinV: 500, rcvMaxZ: 140, rcvMinD: 500, rcvAimX: 450, rcvU: 2000, rcvComp: 1, rcvOff: 140, rcvRun: 600, rcvTurnK: 1, rcvReact: 0.15, rcvMinT: 0.25, rcvMaxT: 2.6, rcvAlign: 0.95, rcvLat: 110, rcvVRun: 1600, rcvMinHit: 900, rcvFlip: 1, rcvLookK: 1, rcvEarly: 0, rcvMinSet: 400, rcvSlip: 0.25, lastBack3: 4700, lastBack2: 2300, lastBack1: 1600,
    exactBall: 1, saveMove: 2, drFree: 0.6, drMaxRel: 0, drSetup: 0, drStrike: 0, drBoost: 20, drFollow: 2, drPick: 1, rdv: 1, rdvFrom: -1000, rdvNear: 120, rdvK: 1.1, rdvFast: 900, rdvMax: 1000, rdvGain: 3, drGood: 800, flipReset: 1, fsFrom: 4500, fsMin: 0.35, fsBack: 135, fsBelow: 35, fsLast: 1500, rsTries: 4, rsMinD: 1400, rsMaxD: 7000, rsKeep: 2600, rsPace: 500, rsMinZ: 480, rsOpp: 330, rsGap: 180, rsTurned: 0.75, rsIn: 380, rsRel: 650, rsTime: 1.6, rsHelp: 1.2, ogAng: 8, carryLook: 1, carryMid: 0, carryIn: 2.5, clFrom: 4500, clLast: 900, shotPick: 1, spFrom: 4000, spMin: 0.3, spWait: 0.4, spCap: 1100, defGo: 3600, defLate: 2, defNoPad: 3600, lastMan: 1, lastManKeep: 500, connectSave: 0.6, exactGap: 0, exactJump: -12, svClose: 1, svCloseD: 1500, svFrom: 1.6, svDeep: 15, lmHold: 0.3, backLook: 1.6, lmBehind: 300, lmHome: 1500, cleanDouble: 1, airSave: 1, asMiss: 220, asEarly: 0.25, kMidX: 0.05, airPlan: 1, apWin: 0.6, apLock: 0.2, apNear: 50, apGraze: 0.5, apGoal: 1.5, apAim: 0.6, apTime: 0.5, apKeep: 0.5, closeIn: 1, ciDist: 1100, ciAlign: 1, ciPower: 0.6, ciTime: 1.2, ciDeep: -6, ciMin: 0.6, ciFlip: 1, ciFlipDeep: -8, airSense: 1, airGoT: 3.2, airContest: 0.8, rehMiss: 90, rehTurn: 4, rehTurnAcc: 25, rehHelp: 0.35, flyGiveUp: 2600, connect: 1, connectR: 150, connectZ: 115, softBack: 70, softBelow: 95, popUp: 1, popUpBoost: 20, popUpRoom: 0, ownThird: 4300, airReserve: 40, raceT: 0.35, dryPen: 0.8, airSaver: 0.45, boxGo: 3600, boxNeed: 2600, airCross: 1, carryCross: 1, crossFrom: 3600, crossWide: 1700, crossOut: 1500, crossZ: 450, boxStay: 3000, boxRun: 1, boxFrom: 0, boxOut: 2400, boxBehind: 600, boxSide: 700, boxPad: 15, boxBoost: 15, airRoles: 1, mateFree: 1, shotOn: 0.3, shotOnDist: 5500, shotOnDot: 0.9, planHits: 1, planCost: 1.5, goAirBase: 0.95, carryFinish: 1600, assistSide: 0.25, assistSideLast: 1, carryCatch: 350, lookBlend: 0, supportAerialBoost: 15, flipTmax: 0.25, airRoll: 1, airRollShare: 0.75, airRollCalm: 0.45, airRollEnd: 0.25, bounceWait: 0, groundZ: 150, ogGuard: 1, ogPost: 1250, ogDist: 4200, takeoffFacing: -1, newFly: 1, flyAfter: 0.25, flyMinT: 0.12, flyCap: 1300, flyLead: 0, flyLeadMax: 600, hitComp: 1, shotSpeed: 2200, flySoftCap: 1300, flyCalm: 120, flySpan: 700, flyAlign: 0.7, flyHold: 700, carrySlip: 0.45, assistBoostOnly: 1, airStrike: 1, strikeT: 0.35, strikeDist: 600, airFlip: 0, flipDist: 260, maxAirBase: 1600, maxAirSkill: 800, aerialMinBoost: 4, assistAcc: 1800, assistMaxT: 2, assistCarry: 1, assistSkill: 0.5,
    airPop: 0, popChance: 0.5, popSkill: 0.25, popBoost: 50, popDist: 1500, popMinGoal: 2600, popOpp: 1300, popRelV: 1800, popAt: 200, popClose: 420, popK: 2.6, popJump: 0.2, popPitch: 0.5, popMaxZ: 140,
    aerialMinZ: 170, aerialAccel: 1020, aerialBoostFrac: 0.6, aerialFacing: -0.2, supportAerialZ: 300,
    jumpMaxZ: 560, reachZ: 520, dodgeDist: 380, flipShotsBase: 0.25, flipShotsSkill: 0.4,
    rotNoBoostDist: 1000, rotNoBoostLevel: 22, padNeedPos: 100, padNeedAtk: 70,
    atkSpeedFar: 1700, atkSpeedNear: 1300, wrongSide: 1.2, wrongInt: 1, wrongIntD: 200, bigPadNeed: 90, bigPadDetour: 6000, aerialAim: 150, aerialApproach: 60, passBend: 50, aerialZComp: 1.8, aerialSetup: 1, airCarry: 1, carryShare: 0.9, carryNotShot: 3300, carryBoost: 15, carryStart: 900, carrySkill: 0, carryBack: 70, carrySoft: 300, carryBackK: 0, carryBelow: 95, carryLose: 1500, carryMaxT: 7, carryKp: 6, carryKd: 3, carryBoostMin: 500, carryRLU: 1, carryDot: 0.4, wallAerial: 1, wallApproach: 100, wallAerialDist: 1500, wallJump: 1, wallCarX: 1800, wallV2: 1, wallAll: 1, wallPreferT: 0.2, wallPreferAll: 0, wallBallD: 496, wallCarD: 2296, wallEntryD: 446, wallEntryX: 3650, wallEntryBack: 400, wallEntryK: 1.5, wallBallX: 3600, wallMinSpeed: 1000, wallDodge: 0, wallJumpZ: 450, wallJumpDist: 1500, setupMinZ: 420, setupRatio: 0.8, setupNear: 500, airShootDist: 3800, airLift: 1.1, aerialMaxT: 4, aerialTBase: 0.45, aerialTPerZ: 1, aerialReplan: 0.1, aerialMinVz: -700, rotFullSpeedDist: 800, possessionMargin: 0.15, dangerDist: 3500, keeperDepth: 250, supportDeep: 1700, speedFlipAng: 0.24, speedFlipDist: 1100, padFlip: 1100, rotFlip: 1600, posSmooth: 2.0, boostMinWant: 1000, boostMargin: 80, boostAng: 0.8, supportSpeed: 2300, padTurnSmall: 0.8, slideAng: 2.0, demoHunt: 1, demoRange: 3000, demoAng: 1.0, demoChance: 0.35, demoMaxT: 2, demoCooldown: 2, kickSpeedflip: 1, kickFlipSide: 2.5, kickReact: 0.12, kickJitter: 0.05, kickAimJit: 20, kickCheat: 1, kickCheatDist: 1300, sfSpeed: 900, sfSkill: 0.5, sfJump: 0.05, sfYaw: 1, sfCancel: 0.4, sfRoll: 1, hfCancel: 0.38, hfMaxFwd: 100, hfJump: 0.05, hfGap: 0.03, orbitK: 0.8, orbitSlideAng: 1.4, orbitBrake: 1400, directDist: 1000, directMinY: -0.45, directSafeY: 1000, shootRange: 5000, postMargin: 180, finalBack: 60, feasK: 1.3, flipAlign: 0.2, saveReflex: 1, guardGoal: 1, alwaysKeeper: 1, keeperV2: 1, kReachR: 110, kMinDepth: 250, kMaxZ: 560, kMargin: 0.15, kJumpT: 0.25, kReplan: 300, kStandBack: 110, kSetR: 130, kSetRHigh: 60, kPickFast: 1, kJumpFwd: 90, kBlockR: 90, kReverseDist: 900, skAim: 0.3, skPace: 0.06, skTouch: 80, skReachT: 0.25, skSaveT: 0.15, saveJumpMinZ: 180, diveMaxZ: 220, diveMaxT: 0.7, kReach: 120, kJumpAny: 1, kBlockDz: 110, kBlockMaxV: 500, kBlockLong: 110, kBlockWide: 100, kAirBoost: 15, kHigh: 1, kHighZ: 180, kHighDepth: 170, kHighSpare: 0.25, kHighStop: 90, kAirMaxT: 1.2, diveSpeed: 500, diveReach: 140, diveLate: 60, flipPredict: 1, flipErrTol: 10, flipHitBack: 60, flipSideGain: 1.5, bigPadBehind: 99999, padTurnBig: 1.3, padDetourSmall: 550, padBoostKeep: 14, backSpeed: 2000, parkDist: 350, parkSpeed: 1100,
  };
  /** Skill from a player rating (about 70-99): reaction, precision, mechanics. */
  function skillOf(rating, me) {
    const s = clamp(((rating || 85) - 70) / 29, 0, 1);
    // me: what this player is good at and likes to do (js/stats.js, RLStats.bot): k = each stat as a skill 0-1, q = how much he
    // goes for it (1 = like anyone). Without it every stat is at the level of the rating.
    const k = me ? me.sk : new Proxy({}, { get: () => s }), q = me ? me.q : new Proxy({}, { get: () => 1 });
    // what a lower rating costs: aim (the shot line is off by a random angle each approach), pace (top speed held),
    // touch timing (the flip into the ball starts a random distance off), reactions, and the aerials it goes for
    const air = P.goAirBase + (1 - P.goAirBase) * k.aer;
    return { s, k, q, style: me ? me.style : null, up: me ? me.up : 0, react: 0.22 - 0.14 * k.rea, aimSd: P.skAim * (1 - k.fin), pace: (1 - P.skPace * (1 - k.spe)) * (1 + 0.035 * clamp(q.spe - 1, -1, 1)), touchSd: P.skTouch * (1 - k.tch), aerial: Math.min(1, air * (q.aer >= 1 ? 1 : 0.45 + 0.55 * q.aer)), maxAerialZ: P.maxAirBase + P.maxAirSkill * k.aer, flipShots: Math.min(1, (P.flipShotsBase + (1 - P.flipShotsBase) * P.flipShotsSkill * k.pow) * (0.5 + 0.5 * q.pow)) };
  }
  /** A chance that depends on the player: p for anyone, more for the one who likes it, much less for the one who does not. */
  const odds = (p, q) => (q >= 1 ? p + (1 - p) * Math.min(1, (q - 1) * 0.6) : p * Math.pow(q, 1.4));

  /**
   * Mechanics: names for everything a player can be seen doing (js/phys/physpitch.js calls them out and counts them).
   * The flicks are a table for one player of moves (runSeq, kind 'flick' with a way): j how long the jump is held; to: the turn to make first,
   * [yaw, nose up, roll] in degrees; sp: or stick inputs [pitch, yaw, roll] held instead; w: not before; max: at the latest; go: which way the flip
   * pushes, in degrees from the way to the goal; cut: the flip is cancelled; dbl: a second jump instead of a flip; none: no flip at all; k: how often.
   */
  const FL = {
    flick: { n: 'Diagonal flick', j: 0.15, to: [-32, 0, 0], w: 0.24, max: 0.42, go: 0, k: 5 }, musty: { n: 'Musty flick', j: 0.17, to: [0, 44, 0], w: 0.32, max: 0.5, go: 0, back: 1, k: 7 }, breezi: { n: 'Breezi flick', j: 0.2, sp: [0.62, 0.4, 1], ang: 225, w: 0.48, max: 1.15, go: 0, k: 4 },
    front: { n: 'Front flick', j: 0.12, w: 0.2, go: 0, k: 5 }, snap: { n: 'Snap flick', j: 0.05, w: 0.09, go: 22, k: 5 }, mawkzy: { n: 'Mawkzy flick', j: 0.07, to: [-38, 0, 0], w: 0.2, max: 0.4, go: 0, k: 4 }, f90: { n: '90 flick', j: 0.17, to: [82, 0, 0], w: 0.3, max: 0.6, go: 0, k: 4 },
    side: { n: 'Side flick', j: 0.14, w: 0.24, go: 58, k: 5 }, hook: { n: 'Hook flick', j: 0.16, to: [25, 0, 42], w: 0.3, max: 0.5, go: 0, k: 3 }, dive: { n: 'Nose-down flick', j: 0.16, to: [0, -28, 0], w: 0.28, max: 0.45, go: 0, k: 5 }, jzr: { n: 'JZR flick', j: 0.2, to: [-42, 12, 0], w: 0.26, max: 0.42, go: 0, k: 3, up: 1 },
    delaymusty: { n: 'Delayed musty', j: 0.17, to: [0, 48, 0], w: 0.55, max: 0.75, go: 0, back: 1, k: 3 }, musty180: { n: '180 musty', j: 0.2, sp: [0, 1, 0], turn: 0.88, nose: 22, w: 0.45, max: 0.95, go: 0, k: 3 }, suffo: { n: 'Suffo flick', j: 0.2, sp: [0, 1, 0], turn: 0.45, w: 0.4, max: 0.85, go: 0, k: 3 }, f270: { n: '270 flick', j: 0.2, sp: [0, 1, 0], ang: 250, w: 0.6, max: 1.3, go: 0, k: 3 },
    classy: { n: 'Classy flick', j: 0.2, sp: [0.4, 1, 0.5], ang: 215, w: 0.45, max: 1.2, go: 0, k: 3 }, tornadof: { n: 'Tornado flick', j: 0.2, sp: [0, 0.7, 1], ang: 285, w: 0.5, max: 1.3, go: 25, k: 3 }, windmill: { n: 'Windmill flick', j: 0.2, sp: [1, 0.8, 0.6], ang: 340, w: 0.5, max: 1.3, go: 0, k: 2.8 }, barrel: { n: 'Barrel flick', j: 0.2, sp: [0, 0, 1], ang: 290, w: 0.5, max: 1.3, go: 0, k: 3 },
    revmusty: { n: 'Reverse musty', j: 0.18, to: [0, -46, 0], w: 0.44, max: 0.65, go: 0, k: 3 }, f45: { n: 'Nose-up 45', j: 0.15, to: [-40, 26, 0], w: 0.28, max: 0.5, go: 0, k: 4 }, f135: { n: '135 flick', j: 0.2, sp: [0, 1, 0], ang: 120, w: 0.4, max: 1, go: 0, k: 5 }, corkscrew: { n: 'Corkscrew flick', j: 0.2, sp: [0.5, 0, 1], ang: 250, w: 0.5, max: 1.3, go: 0, k: 3 }, spin90: { n: 'Whip flick', j: 0.14, sp: [0, 1, 0], ang: 70, w: 0.26, max: 0.8, go: -20, k: 5 }, lean: { n: 'Lean flick', j: 0.16, to: [0, 0, 62], w: 0.3, max: 0.5, go: 0, k: 4 },
    skid: { n: 'Low drive flick', j: 0.06, w: 0.12, go: 0, k: 4 }, twisty: { n: 'Twist flick', j: 0.18, to: [40, 0, 40], w: 0.34, max: 0.6, go: 0, k: 4 }, patient: { n: 'Patient flick', j: 0.2, w: 0.72, go: 0, k: 3 }, fakeside: { n: 'Fake-side flick', j: 0.18, to: [-55, 0, 0], w: 0.4, max: 0.7, go: 30, k: 3 },
    bismillah: { n: 'Bismillah flick', j: 0.1, w: 0.17, go: 32, cut: 1, k: 2.8 }, dpop: { n: 'Double-jump pop', j: 0.18, w: 0.26, dbl: 1, up: 1, k: 3 },
    rotor: { n: 'Rotor flick', j: 0.2, sp: [0, 1, 0], ang: 300, w: 0.6, max: 1.4, go: 0, k: 12 }, somersault: { n: 'Somersault flick', j: 0.2, sp: [1, 0, 0], ang: 285, w: 0.6, max: 1.3, go: 0, k: 12 }, cartwheel: { n: 'Cartwheel flick', j: 0.2, sp: [0, 0.2, 1], ang: 265, w: 0.5, max: 1.2, go: 45, k: 12 }, scoop: { n: 'Scoop flick', j: 0.18, to: [20, 22, -18], w: 0.3, max: 0.5, go: 12, k: 14 }, backhand: { n: 'Backhand flick', j: 0.2, sp: [0, 1, 0], turn: 0.86, w: 0.45, max: 1, go: 48, k: 12 },
    slingshot: { n: 'Slingshot flick', j: 0.18, to: [64, 10, -34], w: 0.36, max: 0.65, go: -24, k: 14 }, moonwalk: { n: 'Moonwalk flick', j: 0.18, sp: [0, 1, 0], turn: 0.86, w: 0.45, max: 1, go: 0, cut: 1, k: 11.2 }, lasso: { n: 'Lasso flick', j: 0.2, sp: [0.12, 1, -0.25], ang: 165, w: 0.42, max: 1.25, go: 20, k: 12 }, vortex: { n: 'Vortex flick', j: 0.2, sp: [0.45, 0.9, 0], ang: 200, w: 0.55, max: 1.35, go: 24, k: 12 }, wiggle: { n: 'Wiggle flick', j: 0.2, sp: [0, 0, 1], alt: [0.2, 0.44], w: 0.62, max: 0.9, go: 40, k: 14 },
  };
  /** Shots in mid-air with a flip won back: first a turn in free flight beside the ball (sticks sp until it has turned ang degrees; hang: just wait), then the flip into it. T: how long that takes. */
  const SHOW = { twister: { n: 'Twister shot', sp: [0, 0, 1], ang: 320, T: 1.15 }, helix: { n: 'Helix shot', sp: [0, 0.6, 1], ang: 300, T: 1.12 }, loop: { n: 'Loop shot', sp: [1, 0, 0], ang: 290, T: 1.15 }, carousel: { n: 'Carousel shot', sp: [0, 1, 0], ang: 172, T: 0.85 }, hesi: { n: 'Hesitation shot', hang: 0.42, T: 0.42 } };
  const MECH = Object.assign({ flick: 'Diagonal flick', musty: 'Musty flick', breezi: 'Breezi flick', r180: '180 flick', lateflick: 'Late flick', helireset: 'Heli reset', tornado: 'Tornado air dribble' }, Object.fromEntries(Object.entries(FL).map(([k, x]) => [k, x.n])),
    { arsenalreset: 'Arsenal reset', overreset: 'Front-over reset', barrelreset: 'Barrel reset', twistreset: 'Twist reset', stallreset: 'Stall reset', sidereset: 'Side-flip off the reset', airmusty: 'Air musty', airside: 'Air side flick', invcarry: 'Upside-down air dribble', knifecarry: 'Knife-edge air dribble', switchcarry: 'Switchback air dribble', invaerial: 'Upside-down aerial', sidedash: 'Side wavedash', backdash: 'Back wavedash', diagdash: 'Diagonal wavedash' });
  /** What a flip won back off the ball is spent on to win the next one: [pitch, yaw, roll] of the flip, then of the cancel for c seconds. */
  const CH = { stallreset: { n: 'Stall reset', f: [0, 1, -1] }, maktuf: { n: 'Maktuf', f: [1, 0, 0], x: [-1, 0, 1], c: 0.28 }, jakze: { n: 'Jakze flip', f: [-1, 0, 0], x: [1, 0, 0], c: 0.3 }, murie: { n: 'Murie reset', f: [1, 0, 0], x: [-1, 0, 0], c: 0.3 }, rapid: { n: 'Rapid flip', f: [-0.8, 0.6, 0], x: [1, 0, 0.15], c: 0.26 }, shay: { n: 'Shay reset', f: [1, 0.25, 0], x: [-1, 0, 0.1], c: 0.28 }, tko: { n: 'TKO flip', f: [-0.7, -0.7, 0], x: [1, 0, -0.2], c: 0.28 } };
  Object.keys(CH).forEach((k) => { MECH[k] = CH[k].n; }); Object.keys(SHOW).forEach((k) => { MECH[k] = SHOW[k].n; }); MECH.bank = 'Bank shot';
  Object.assign(MECH, { evample: 'Evample reset', cabbage: 'Cabbage muncher', purple: 'Purple shot', mustypop: 'Musty pop', airstall: 'Air stall', helicarry: 'Helicopter air dribble', snapcarry: 'Snap-roll air dribble', slowcarry: 'Slow-roll air dribble', pendcarry: 'Pendulum air dribble', knifeaerial: 'Knife-edge aerial', tornadoaerial: 'Tornado aerial', switchaerial: 'Switchback aerial', pogo: 'Pogo', turtle: 'Turtle reset', ceilpinch: 'Ceiling pinch', halfflip: 'Half flip', speedflip: 'Speed flip', fastaerial: 'Fast aerial', wavedash: 'Wavedash', flipreset: 'Flip reset', airdribble: 'Air dribble', roofdribble: 'Ground dribble', groundpop: 'Ground pop', wallair: 'Wall carry', ceiling: 'Ceiling shot', kuxir: 'Kuxir pinch', groundpinch: 'Ground pinch', doubletap: 'Double tap' });
  const NEWFL = { rotor: 0.45, somersault: 0.4, cartwheel: 0.6, scoop: 0.3, backhand: 3, slingshot: 0.6, moonwalk: 3.2, lasso: 3, vortex: 2.4, wiggle: 0.9 }; // (the creative ones)
  const FLK = Object.keys(FL), hashN = (t) => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
  function Bot(index, team, rating, me) {
    this.i = index; this.team = team; this.sign = team === 0 ? 1 : -1; // attacking direction along y
    this.sk = skillOf(rating, me);
    this.seq = null; // a running input sequence (jump / dodge / aerial take-off)
    this.mode = 'drive';
    this.aer = null;
  }

  /** Something that only counts when it meets the ball: named at the touch (within s seconds), forgotten without one. */
  Bot.prototype.will = function (k, s, f) { this.pend = { k, at: this.S.tick, to: this.S.tick + s * 120, f }; };
  /** He did something with a name: called out and counted. */
  Bot.prototype.did = function (k) { if (/^(twister|helix|loop|carousel|hesi|bank|pogo|turtle|ceilpinch|cabbage|mustypop|airstall|purple|maktuf|murie|shay|jakze|rapid|tko|evample)$/.test(k)) this.lastM = { k, t: this.S ? this.S.tick / 120 : 0 }; (this.mechQ = this.mechQ || []).push(k); const N = this.mechN = this.mechN || {}; N[k] = (N[k] || 0) + 1; };
  /** Which flick: everybody has three of their own that come up most (by name), the hard ones need the skill. */
  Bot.prototype.pickFlick = function (near, rush) { // near: a shot at goal (undefined: any)
    if (!this.ownFl) { const id = this.name || 'bot' + this.i; this.ownFl = [0, 1, 2].map((q) => FLK[Math.floor(hashN(id + '|fl' + q) * FLK.length)]); } const f = this.sk.k.flk; let t = 0; const l = FLK.map((k) => { const w = FL[k].k * (this.ownFl.includes(k) ? 6 : 1) * (NEWFL[k] ? (near === false ? P.flFar : P.flMore * NEWFL[k]) : 1) * (rush && FL[k].w > rush ? P.flRush : 1) * (FL[k].j >= 0.2 ? 0.15 + f * 1.3 : 1); t += w; return [k, w]; }); let r = Math.random() * t; for (const [k, w] of l) if ((r -= w) <= 0) return k; return 'front';
  };
  // ---------- low-level control ----------
  /** Steer and pedal toward a point on the ground, arriving at about `speed`. */
  /** A pad worth the detour on the way to `target` (big pads when low, small ones roughly on the line), or null. */
  Bot.prototype.padOnWay = function (c, S, target, need) {
    if (!S.pads || c.boost > need) return null;
    const to = flat(sub(target, c.p)), dist = len(to);
    let best = null, bestCost = 1e9;
    for (const pd of S.pads) {
      if (!pd.active && pd.cooldown > 1) continue;
      const a = len(flat(sub(pd.p, c.p))), b = len(flat(sub(target, pd.p))), detour = a + b - dist;
      if (a < 80) continue;
      // only pads roughly ahead (a pad behind costs a turn-around, not just the extra distance): small ones on the line,
      // big ones worth a real detour
      const sp = len(flat(c.v)), hd = sp > 500 ? norm(flat(c.v)) : flat(c.f), toP = norm(flat(sub(pd.p, c.p)));
      const turn = Math.acos(clamp(dot(hd, toP), -1, 1));
      if (turn > (pd.big ? P.padTurnBig : P.padTurnSmall) && a > 300) continue;
      const cost = detour + turn * sp * 0.4 - (pd.big ? 1100 : 300) * (1 - c.boost / 100);
      if ((pd.big ? detour < 2600 : detour < P.padDetourSmall) && cost < bestCost) { bestCost = cost; best = pd; }
    }
    return best;
  };
  /** Ball direction (degrees from the car's heading) against how far off the car's centre line it sits at contact
   *  (measured on RocketSim; the same for a flip and for driving through, at any speed: physics/validate/flipmap.js). */
  const OFFMAP = [[0, 0], [3, 15], [7, 30], [12, 45], [19, 60], [26, 75], [33, 90], [39, 105]];
  const OFFMAP_DIR = (off) => { for (let i = 1; i < OFFMAP.length; i++) if (off <= OFFMAP[i][1]) { const [da, a] = OFFMAP[i - 1], [db, b] = OFFMAP[i]; return da + (db - da) * (off - a) / (b - a); } return null; };
  /** Turning radius at a forward speed (Rocket League's steering curvature table). */
  const turnRadius = (v) => {
    const T = [[0, 0.0069], [500, 0.00398], [1000, 0.00235], [1500, 0.001375], [1750, 0.0011], [2300, 0.00088]];
    v = clamp(Math.abs(v), 0, 2300);
    for (let i = 1; i < T.length; i++) if (v <= T[i][0]) { const [a, ka] = T[i - 1], [b, kb] = T[i], k = ka + (kb - ka) * (v - a) / (b - a); return 1 / k; }
    return 1 / 0.00088;
  };
  Bot.prototype.driveTo = function (c, target, speed, out, noBoost) {
    // high on a wall with somewhere to be out on the field: jump off rather than drive all the way down (what players do)
    if (P.wallJump && c.onGround && c.u[2] < 0.5 && c.p[2] > P.wallJumpZ && !this.seq) {
      const dd = flat(sub(target, c.p));
      if (len(dd) > P.wallJumpDist && dot(norm(dd), norm(flat(c.u))) > 0.55) { this.startSeq('walljump'); return { ang: 0, dist: len(dd) }; }
    }
    const d = sub(target, c.p), dist = Math.abs(c.u[2]) > 0.7 ? len(flat(d)) : len(d);
    const fx = dot(d, c.f), rx = dot(d, c.r), ang = Math.atan2(rx, fx);
    const yawRate = dot(c.w, c.u);
    out.steer = clamp(ang * 3.2 - yawRate * 0.25, -1, 1);
    const fwdSpeed = dot(c.v, c.f);
    const want = (speed == null ? MAXV : speed) * (this.sk ? this.sk.pace : 1);
    if (Math.abs(ang) > P.slideAng && fwdSpeed > 700 && dist < 1500) out.handbrake = true; // powerslide only for a real turn-around
    if (Math.abs(ang) > 2.5 && fwdSpeed < P.hfMaxFwd && fwdSpeed > -900 && dist > 500 && c.onGround && Math.abs(c.u[2]) > 0.95 && (this.flipCd || 0) <= 0) {
      this.flipCd = 1.2; this.startSeq('halfflip', { roll: Math.sign(ang) || 1 }); // turn round fast, the way players do
    }
    if (want > fwdSpeed + 60) { out.throttle = 1; if (!noBoost && want > P.boostMinWant && want > fwdSpeed + P.boostMargin && Math.abs(ang) < P.boostAng && c.boost > 0 && c.onGround) out.boost = true; }
    else if (want < fwdSpeed - 150) out.throttle = -1;
    else out.throttle = want > 50 ? 0.05 : 0;
    if (Math.abs(ang) > 2.2 && dist < 900 && fwdSpeed < 500) out.throttle = Math.max(out.throttle, 0.6);
    // no boost into a turn the faster car couldn't make (the circle grows with speed)
    if (out.boost && Math.abs(ang) > 0.2) { const R2 = turnRadius(fwdSpeed + 350), c2 = add(c.p, mul(c.r, (Math.sign(rx) || 1) * R2)); if (len(flat(sub(target, c2))) < R2) out.boost = false; }
    // the target inside the turning circle: full lock can never reach it (the car would orbit) - lose speed so the
    // circle shrinks, or slide round when it's well behind
    if (c.onGround && fwdSpeed > 400 && Math.abs(ang) > 0.25) {
      const R = turnRadius(fwdSpeed), side = Math.sign(rx) || 1, ctr = add(c.p, mul(c.r, side * R));
      if (len(flat(sub(target, ctr))) < R * P.orbitK) {
        out.boost = false; this.dbg = (this.dbg || '') + '+orbit';
        if (Math.abs(ang) > P.orbitSlideAng) { out.handbrake = true; out.throttle = 1; }
        else out.throttle = fwdSpeed > P.orbitBrake ? -1 : 0;
      }
    }
    return { ang, dist };
  };

  /** Point the nose along `dir` with the roof toward `up` (PD on the car's angular velocity). */
  Bot.prototype.aim = function (c, dir, up, out) {
    const df = dot(dir, c.f), dr = dot(dir, c.r), du = dot(dir, c.u);
    const ep = Math.atan2(du, Math.hypot(df, dr) * Math.sign(df || 1)), ey = Math.atan2(dr, df);
    const pitchRate = -dot(c.w, c.r), yawRate = dot(c.w, c.u), rollRate = -dot(c.w, c.f);
    out.pitch = clamp(ep * 3.4 - pitchRate * 0.55, -1, 1);
    out.yaw = clamp(ey * 3.4 - yawRate * 0.55, -1, 1);
    const U = up || [0, 0, 1], er = Math.atan2(dot(U, c.r), dot(U, c.u));
    out.roll = Math.abs(df) > 0.5 ? clamp(er * 2.2 - rollRate * 0.4, -1, 1) : 0;
    return df;
  };

  // ---------- reading the play ----------
  /** Earliest moment this car can be at the ball (ground or low ball), with the time it would take. */
  Bot.prototype.reach = function (c, pred, maxZ) {
    const sp = Math.max(0, dot(c.v, c.f)), boost = c.boost, wait = this.sk.react * 0.5 + P.skReachT * (1 - this.sk.s);
    // distance a car covers in t: accelerate (throttle + boost while it lasts) up to 2300
    const acc = boost > 10 ? 1600 : 900, tAcc = Math.max(0, (MAXV - sp) / acc), full = sp * tAcc + 0.5 * acc * tAcc * tAcc, X = c.p[0], Y = c.p[1], Z = c.p[2], r = c.r, f = c.f;
    for (const s of pred) {
      if (s.p[2] > maxZ) continue;
      const dx = s.p[0] - X, dy = s.p[1] - Y, d = Math.max(0, Math.sqrt(dx * dx + dy * dy) - 120), t = s.t, t0 = Math.max(0, t - wait);
      if ((t0 < tAcc ? sp * t0 + 0.5 * acc * t0 * t0 : full + MAXV * (t0 - tAcc)) < d) continue; // (not even if it needed no turn: most of the path)
      const dz = s.p[2] - Z, turn = Math.abs(Math.atan2(dx * r[0] + dy * r[1] + dz * r[2], dx * f[0] + dy * f[1] + dz * f[2])) * 0.35;
      const tt = Math.max(0, t - turn - wait);
      const cover = tt < tAcc ? sp * tt + 0.5 * acc * tt * tt : full + MAXV * (tt - tAcc);
      if (cover >= d) return { s, t };
    }
    return null;
  };

  /** Up and still going for the ball (not: has hit it and is on the way down). */
  Bot.prototype.stillOn = function (S) {
    const c = S.cars[this.i], d = len(sub(S.ball.p, c.p));
    if (this.carry) return d < 700;
    return !!this.aer && !(c.hitTick >= 0 && this.aer.st != null && c.hitTick >= this.aer.st && d > 500);
  };
  /** Roughly when this car could meet the ball in the air (run, take off, fly), or null. */
  Bot.prototype.airReach = function (c, pred) {
    const sp = Math.max(700, len(c.v));
    for (const q of pred) {
      if (q.p[2] < 250 || q.p[2] > this.sk.maxAerialZ || q.t < 0.4) continue; if (q.t > P.airGoT) break;
      const e = flat(sub(q.p, c.p)), d = len(e); if (0.25 + q.p[2] / 1500 + d / Math.min(2000, sp + 500) >= q.t + 0.15) continue; const turn = Math.acos(clamp(dot(flat(c.f), norm(e)), -1, 1)) * 0.3;
      if (turn + 0.25 + q.p[2] / 1500 + d / Math.min(2000, sp + 500) < q.t + 0.15) return q.t;
    }
    return null;
  };
  /** Where to put the ball: the opponent goal (a spot inside the posts), or clear it to the side when defending. */
  Bot.prototype.shotTarget = function (c, ball) {
    const goal = [clamp(ball[0] * 0.3, -650, 650), this.sign * (GOAL_Y + 200), 300];
    const behind = this.sign * (ball[1] - c.p[1]) > -200; // the car is between the ball and its own goal (or level)
    if (behind) { const cx = this.centreTarget(c, ball); return cx || this.passTarget(c, ball) || goal; }
    return [Math.sign(ball[0] - c.p[0] || ball[0] || 1) * 4096, ball[1] + this.sign * 600, 400]; // on the wrong side: knock it sideways to the wall (never back at our goal)
  };

  /**
   * How good is a pass: a ball from p at velocity u, down at tg after T seconds, for player m? The race at the end of it (how
   * much sooner he is there than any of them) and on the way (can one of them cut it out?), in seconds: above 0 it arrives.
   */
  const reachT = (q, x) => { const e = flat(sub(x, add(q.p, mul(flat(q.v), 0.2)))), d = Math.max(0, len(e) - 130), n = norm(e), al = dot(norm(flat(q.f)), n); return 0.2 + d / clamp(dot(q.v, n) * 0.6 + 900, 900, q.boost > 15 ? 2100 : 1500) + (al < 0.2 ? 0.4 : 0) + (x[2] > 300 ? (q.boost > 15 ? 0.25 : 0.8) : 0) + (q.p[2] > 250 ? 0.25 : 0); };
  function passMargin(S, team, m, p, u, tg, T) {
    const opp = S.cars.filter((q) => q.team !== team && !q.demoed), mate = Math.max(T, reachT(S.cars[m], tg)); let w = 9; for (const o of opp) {
      w = Math.min(w, reachT(o, tg) - mate); for (const k of [0.3, 0.55, 0.8]) { const t = T * k, x = [p[0] + u[0] * t, p[1] + u[1] * t, Math.max(93, p[2] + u[2] * t - 325 * t * t)]; if (x[2] < 420) w = Math.min(w, reachT(o, x) - t + P.pmLane); }
    }
    return { m: w, late: Math.max(0, mate - T) };
  }
  /**
   * A pass looked for before the touch: is a teammate better placed than the shot from here? Free, ahead or square in front of
   * their goal, and in a direction this approach can send the ball. The choice is kept for the approach (see attack).
   */
  Bot.prototype.passTarget = function (c, ball) {
    if (!P.touch || !P.passLook || !this.S || this.wantPass === false || this.sign * ball[1] < P.passFrom - 2600 * clamp(this.sk.q.vis - 1, 0, 1)) return null; const S = this.S, now = S.tick / 120, g = this.sign, K = this.pl;
    if (K && now - K.at < 0.1) return K.tg; const gd = GOAL_Y - g * ball[1], opp = S.cars.filter((q) => q.team !== this.team && !q.demoed), toB = norm(flat(sub(ball, c.p))), near = len(flat(sub(ball, c.p)));
    // how good is the shot from here: near, central, nobody between
    const cov = opp.reduce((n, o) => { const e = sub(o.p, ball), dr = norm(flat(sub([0, g * GOAL_Y, 0], ball))), a = dot(flat(e), dr); return a > 0 && a < gd + 200 ? Math.min(n, len(flat(sub(e, mul(dr, a))))) : n; }, 1500), shot = clamp(1 - gd / 5500, 0, 1) * (Math.abs(ball[0]) > 1200 + gd * 0.5 ? 0.3 : 1) * (cov < 350 ? 0.5 : 1);
    let best = null; S.cars.forEach((q, j) => {
      if (j === this.i || q.team !== this.team || q.demoed) return; const lead = 0.8 * len(flat(sub(q.p, ball))) / 2100;
      // to where he is running, or into the space in front of their goal he can run into
      const spots = [[clamp(q.p[0] + q.v[0] * lead, -3000, 3000), g * q.p[1] + clamp(g * q.v[1] * lead, 0, 2000) + 450]]; if (gd < 6200) for (const y of [3900, 3200, 2400]) spots.push([0, y], [-Math.sign(ball[0]) * 700, y], [Math.sign(ball[0]) * 500, y]);
      for (const [x, y0] of spots) {
        const y = clamp(y0, -4200, GOAL_Y - 1000), tg = [x, g * y, gd < 6200 ? P.passZ : 120], far = len(flat(sub(tg, ball))); if (far < 900 || far > 6000) continue;
        const e = flat(sub(tg, q.p)), run = Math.max(0, len(e) - 250) / clamp(dot(q.v, norm(e)) + 700, 900, 2100) + (dot(norm(e), norm(flat(q.f))) < 0.3 ? 0.5 : 0), tb = Math.max(far / 2300, Math.min(far / P.passSlow, run)); if (run > tb + P.passWait || g * tg[1] < g * ball[1] - (gd < 4200 ? 2700 : 500)) continue;
        const d = norm(flat(sub(tg, ball))), al = dot(d, toB); if (al < (!c.onGround ? 0.6 : near > 1500 ? 0 : 0.2)) continue;
        let foe = opp.reduce((n, o) => Math.min(n, len(flat(sub(add(o.p, mul(o.v, Math.min(0.6, tb * 0.4))), tg)))), 2500); if (P.pm) { const T = Math.max(0.35, tb), u = [(tg[0] - ball[0]) / T, (tg[1] - ball[1]) / T, (tg[2] - ball[2]) / T + 325 * T], M = passMargin(S, this.team, j, ball, u, tg, T); if (M.m < P.pmPlan - clamp(1 - (GOAL_Y - y) / 6500, 0, 1) * P.pmDare) continue; foe = 900 + clamp(M.m, -0.2, 0.8) * P.pmVal; } else if (foe < P.passFree) continue; if (opp.some((o) => { const w = flat(sub(o.p, ball)), a = dot(w, d); return a > 150 && a < 1600 && len(sub(w, mul(d, a))) < 240; })) continue; // (straight into a blocker)
        const val = clamp(1 - (GOAL_Y - y) / 6500, 0, 1) * (Math.abs(x) < 1700 ? 1 : 0.6) + foe / 9000 + al * 0.25 - far / 14000 - Math.max(0, run - tb) * 0.2; if (!best || val > best.val) best = { val, tg, j, tb };
      }
    });
    const tg = best && best.val > shot + P.passGain - P.visGain * clamp(this.sk.q.vis - 1, -1, 1.2) ? best.tg : null; this.pl = { at: now, tg, j: tg ? best.j : -1, tb: tg ? best.tb : 0 }; if (tg) this.lastPl = this.pl; if (tg) this.passAim = now; return tg;
  };
  /** From a corner the angle is poor: centre it instead - across the front of the goal, leading a teammate who is
   *  open there so they can hit it first time (receive() below). Only with such a teammate; null when shooting is the play. */
  Bot.prototype.centreTarget = function (c, ball) {
    if (!P.centre || !this.S) return null;
    const toGoal = this.sign * (this.sign * GOAL_Y - ball[1]), ax = Math.abs(ball[0]);
    if (toGoal > P.centreY || ax < P.centreX + Math.max(0, toGoal - 600) * P.centreSlope) return null;
    // a teammate open in front of the goal, away from the ball (not one standing next to it)
    const mates = this.S.cars.filter((q, j) => { if (j === this.i || q.team !== this.team || q.demoed) return false; const d = this.sign * (this.sign * GOAL_Y - q.p[1]); return d > P.centreMinD - 300 && d < P.centreMate && Math.abs(q.p[0]) < P.centreMateX && len(flat(sub(q.p, ball))) > P.centreMateGap; });
    if (!mates.length) return null;
    // lead the teammate: where they will be in a moment, kept in front of the goal
    const m = mates.sort((a, b) => Math.abs(a.p[0]) + this.sign * (this.sign * GOAL_Y - a.p[1]) - Math.abs(b.p[0]) - this.sign * (this.sign * GOAL_Y - b.p[1]))[0];
    const lx = m.p[0] + m.v[0] * P.centreLead, ly = m.p[1] + m.v[1] * P.centreLead;
    const d = clamp(this.sign * (this.sign * GOAL_Y - ly), P.centreMinD, P.centreMaxD);
    return [clamp(lx, -P.centreMaxX, P.centreMaxX), this.sign * (GOAL_Y - d), P.centreZ];
  };

  // ---------- sequences (jumps, dodges) ----------
  Bot.prototype.startSeq = function (kind, opt) {
    // game sense before a touch: a flip / jump shot in our half that would send the ball at our own goal is not made
    // (saves are: the ball is going in anyway)
    if (P.ogGuard && (kind === 'dodge' || kind === 'jumpshot') && !(opt && opt.speed) && this.S && this.ownGoalRisk(this.S) && !this.ballGoingIn()) { this.dbg = 'og-hold'; return; }
    if (P.connect && (kind === 'dodge' || kind === 'jumpshot') && !(opt && opt.speed) && (!this.saving || P.connectSave && this.pred && this.inT() > P.connectSave) && this.S && this.pred && !this.S.kickoffPhase && this.S.cars[this.i].u[2] > 0.7 && !this.connects(kind, opt || {})) { this.dbg = 'hold'; return; }
    this.seq = Object.assign({ kind, t: 0 }, opt || {});
  };
  /** Will this flip / jump shot meet the ball? The car's path through it (its speed, the jump, the flip's push) against
   *  the ball's: true when they come within reach of each other. A flip that misses costs a second and the play. */
  /** How long until the ball is in our net as it flies now (9: it is not on its way in). */
  Bot.prototype.inT = function () { const q = this.pred.find((q) => -this.sign * q.p[1] > 5130 && Math.abs(q.p[0]) < 890 && q.p[2] < 640); return q ? q.t : 9; };
  Bot.prototype.connects = function (kind, o) {
    // the flip or jump played through against the ball's path: does the car's box meet it?
    const c = this.S.cars[this.i], f = norm(flat(c.f)), dg = kind === 'dodge', at = dg ? 0.1 : o.dodgeAt || 9, end = dg ? 0.7 : o.dbl ? 1.1 : 0.9; let d = false, h = f, x = c.p, v = flat(c.v), t0 = 0;
    for (let t = 0; t <= end; t += 1 / 60) {
      const q = ballAt(this.S, this.pred, t).p;
      if (!d && t >= at) {
        x = add(c.p, mul(v, t)); t0 = t; d = true; let to;
        if (dg) { const k = flipPush(o.fx || 0, o.rx || 0, len(v)); to = add(mul(f, k[0]), mul(norm(flat(c.r)), k[1])); } else { h = norm(flat(sub(q, x))); to = mul(h, 530); }
        v = add(v, to); const sp = len(v); if (sp > MAXV) v = mul(v, MAXV / sp);
      }
      const y = add(x, mul(v, t - t0)); if (Math.abs(q[0] - y[0]) > 200 || Math.abs(q[1] - y[1]) > 200) continue;
      if (boxGap(y[0], y[1], h, Math.max(17, dg ? flipZ(t) : t < at ? jumpZ(t, !!o.dbl) : jumpZ(at, !!o.dbl) + Math.min(45, 330 * (t - at))), q) < (dg ? P.exactGap : P.exactJump)) return true;
    }
    return false;
  };
  /** Would a touch now send the ball toward our own goal? The ball leaves roughly along the car-to-ball line (plus the
   *  car's speed): if that line, carried on, crosses our goal line inside the posts (with a margin) and the ball is in
   *  our half, it is a risk. */
  Bot.prototype.ownGoalRisk = function (S) {
    const c = S.cars[this.i], b = S.ball.p, ownY = -this.sign * GOAL_Y;
    if (this.sign * b[1] > 0) return false; // their half
    const d = norm(add(mul(norm(flat(sub(b, c.p))), 1400), mul(flat(c.v), 0.6))); // where the touch sends it
    if (this.sign * d[1] > -0.15) return false; // not toward our end
    const t = (ownY - b[1]) / d[1]; if (t <= 0) return false;
    const x = b[0] + d[0] * t;
    return Math.abs(x) < P.ogPost && Math.abs(ownY - b[1]) < P.ogDist;
  };
  /** Is the ball (by the latest prediction) on its way into our own goal within 3 s? A save may touch it whatever
   *  the touch does; a ball that is not going in must not be turned into one. */
  Bot.prototype.ballGoingIn = function () {
    const pred = this.pred; if (!pred) return true;
    for (const q of pred) { if (q.t > 3) break; if (this.sign * q.p[1] < -GOAL_Y + 30 && Math.abs(q.p[0]) < 893 && q.p[2] < 642) return true; }
    return false;
  };
  /** Time until the car's front meets the ball at the current closing speed. */
  Bot.prototype.contactT = function (c, S) { const toB = sub(S.ball.p, c.p), dn = len(toB), rel = dot(sub(c.v, S.ball.v), norm(toB)); return rel > 50 ? Math.max(0, dn - 165) / rel : Infinity; };
  Bot.prototype.runSeq = function (c, dt, out) {
    const q = this.seq; q.t += dt;
    if (q.kind === 'dodge') {
      // jump, release, then jump again with the stick toward the ball: a front / diagonal flip into it
      if (q.t < 0.07) { out.jump = true; }
      else if (q.t < 0.1) { out.jump = false; }
      else if (q.t < 0.13) { out.jump = true; out.pitch = -q.fx; out.yaw = q.rx; out.roll = 0; }
      else if (q.t < 0.9) { out.pitch = -q.fx * 0.2; }
      else this.seq = null;
      out.throttle = 1;
      return true;
    }
    if (q.kind === 'speedflip') {
      // a speed flip: jump, a diagonal front flip, cancelled at once (stick back) with the roll keeping the wheels down,
      // boosting all the way - the flip's speed without the time a full flip spends tumbling
      if (!q.cnt) { q.cnt = 1; this.did('speedflip'); }
      out.boost = c.boost > 0; out.throttle = 1;
      if (q.t < P.sfJump) { out.jump = true; }
      else if (q.t < P.sfJump + 0.03) { out.jump = false; }
      else if (q.t < P.sfJump + 0.06) { out.jump = true; out.pitch = -1; out.yaw = q.dir * P.sfYaw; }
      else if (q.t < P.sfCancel) { out.pitch = 1; out.roll = q.dir * P.sfRoll; }
      else { const r = global.RLU.reorient(c, global.RLU.lookAt(q.f0 || c.f, [0, 0, 1]), q.ro || (q.ro = {}), dt); out.pitch = r.pitch; out.yaw = r.yaw; out.roll = r.roll; }
      if ((q.t > 0.3 && c.onGround) || q.t > 1.2) this.seq = null;
      return true;
    }
    if (q.kind === 'pop') {
      // the pop into an air dribble: a held jump with the nose tipping up scoops the ball off the ground; then, still
      // rising with boost, the aerial / carry takes over (see think: the in-air branch tries an aerial after a pop)
      out.throttle = 1; out.jump = q.t < P.popJump; out.pitch = q.t < P.popJump + 0.15 ? P.popPitch : 0; out.boost = q.t > 0.08 && c.boost > 0;
      if (q.t > P.popJump + 0.12) { this.seq = null; this.popT = this.S ? this.S.tick / 120 : 0; }
      return true;
    }
    if (q.kind === 'flick' && FL[q.way]) { // a flick from the table (FL): up with the ball, turn, flip through it
      const M = FL[q.way], now = this.S.tick / 120; out.throttle = 0; if (!q.f0) { q.f0 = norm(flat(c.f)); q.g = q.aim ? norm(flat(q.aim)) : q.f0; q.dir = q.dir || (Math.random() < 0.5 ? 1 : -1); q.ang = 0; } this.flickKind = q.way; q.soft = !q.fl;
      if (!q.fl) {
        this.flickT = null; out.jump = q.t < M.j; q.ang += len(c.w) * dt * 57.3; let ok = true;
        if (M.sp) { if (q.t > 0.03) { out.pitch = M.sp[0]; out.yaw = M.sp[1] * q.dir; out.roll = M.sp[2] * q.dir * (M.alt ? (q.t < M.alt[0] ? 1 : q.t < M.alt[1] ? -1 : 0) : 1); if (M.alt && q.t >= M.alt[1]) out.roll = clamp(c.r[2] * 4, -1, 1); } const back = -dot(norm(flat(c.f)), q.g); if (M.turn != null) { ok = back > M.turn; if (!M.sp[2]) out.roll = clamp(c.r[2] * 4, -1, 1); if (!M.sp[0]) out.pitch = clamp(((M.nose && back > 0 ? 0.4 : 0) - c.f[2]) * 4, -1, 1); } if (M.ang) ok = q.ang > M.ang; if (P.flLevel && ok && (q.way === 'lasso' || q.way === 'vortex')) q.lv = 1; if (q.lv) { /* turned: level off before the flip */ ok = true; this.aim(c, norm(flat(c.f)), [0, 0, 1], out); } }
        else if (M.to && q.t > 0.03) { const y = M.to[0] * q.dir / 57.3, p = M.to[1] / 57.3, rl = M.to[2] * q.dir / 57.3, h = q.g, s = [-h[1], h[0], 0], d = norm([(h[0] * Math.cos(y) + s[0] * Math.sin(y)) * Math.cos(p), (h[1] * Math.cos(y) + s[1] * Math.sin(y)) * Math.cos(p), Math.sin(p)]); this.aim(c, d, norm(add([0, 0, Math.cos(rl)], mul([-d[1], d[0], 0], Math.sin(rl)))), out); ok = dot(c.f, d) > 0.95; }
        if (q.t >= M.w && q.t > M.j + 0.04 && (ok || !M.max || q.t > M.max)) { const e = sub(this.ballP, c.p), up = this.S.ball.v[2] - c.v[2]; /* the ball still on its way up from the roof, or not close: the flip would go through under it - wait for it */ if (!(P.flWait > 0) || (len(e) < P.flGap && up < P.flRise && (!q.lv || c.u[2] > P.flLevel)) || (q.wt = (q.wt || 0) + dt) > P.flWait || c.airTime > 1.18) { q.fl = q.t; q.ok = ok; } }
      }
      if (q.fl) { const e = q.t - q.fl; if (!M.up || e < 0.05) this.flickT = M.up ? null : e < 0.32 ? now : this.flickT; this.flickS = e < 0.35 ? now : this.flickS; if (!q.hit) { q.hit = 1; const b = sub(this.ballP, c.p); if (len(b) > P.flNear || b[2] < 20) { this.seq = null; this.flickOff = (this.flickOff || 0) + 1; return false; } this.will(q.way, 0.45); }
        if (M.none) { out.pitch = 1; out.boost = c.boost > 0; if (e > 0.25) this.seq = null; }
        else if (M.dbl) { out.jump = e < 0.05; if (e > 0.4) this.seq = null; }
        else { if (q.fx2 == null) { if (P.flLead && q.shot && this.S) { /* the push that, together with the ball's own run, sends it to the gap */ const B0 = this.S.ball, T = this.gapDir(this.S, c, B0.p), v = flat(B0.v), l = mul(sub(v, mul(T, dot(v, T))), -1 / P.flLead), n = Math.min(0.8, len(l)), u = n > 0.01 ? mul(norm(l), n) : [0, 0, 0]; q.g = norm(add(mul(T, Math.sqrt(1 - n * n)), u)); } const a = (M.go || 0) * q.dir / 57.3, h = q.g, W = [h[0] * Math.cos(a) - h[1] * Math.sin(a), h[1] * Math.cos(a) + h[0] * Math.sin(a), 0], f = norm(flat(c.f)); q.fx2 = M.back ? -1 : dot(W, f); q.rx2 = M.back ? 0 : dot(W, [-f[1], f[0], 0]); }
          if (e < 0.045) { out.jump = true; out.pitch = -q.fx2; out.yaw = q.rx2; } else if (M.cut) out.pitch = e < 0.4 ? q.fx2 : 0; else out.pitch = -q.fx2 * 0.2; if (e > 0.7) this.seq = null; } }
      if (c.onGround && q.t > 0.5) this.seq = null; return true;
    }
    if (q.kind === 'flick' && q.way === 'r180') { // the 180 flick: up with the ball, half a turn under it, and a backflip through it (which now goes ahead)
      out.throttle = 0; if (!q.f0) q.f0 = norm(flat(c.f)); this.flickKind = 'r180'; this.flickT = q.fl && q.t < q.fl + 0.3 ? this.S.tick / 120 : q.fl ? this.flickT : null; q.soft = !q.fl; const turned = -dot(c.f, q.f0);
      if (q.t < P.f8Jump) out.jump = true; if (!q.fl) { if (q.t > 0.03) out.yaw = q.dir || (q.dir = Math.random() < 0.5 ? 1 : -1); out.pitch = clamp(-c.f[2] * 4, -1, 1); out.roll = clamp(c.r[2] * 4, -1, 1); if (q.t > P.f8Jump + 0.05 && (turned > P.f8Turn || q.t > P.f8Max)) q.fl = q.t; }
      if (q.fl) { if (!q.cnt) { q.cnt = 1; const b = sub(this.ballP, c.p); if (len(b) > P.flNear || b[2] < 20) { this.seq = null; return false; } this.will('r180', 0.45); } const d = clamp(dot(q.aim || q.f0, c.r), -0.5, 0.5); if (q.t < q.fl + 0.04) { out.jump = true; out.pitch = 1; out.yaw = d; } else out.pitch = 0.2; if (q.t > q.fl + 0.75) this.seq = null; } if (c.onGround && q.t > 0.5) this.seq = null; return true;
    }
    if (q.kind === 'flick' && q.way === 'late') { // the late flick: up with the ball and nothing happens - until the other one has jumped
      out.throttle = 1; this.flickKind = 'lateflick'; if (q.t < P.lfHold) this.flickT = null; else if (q.t < P.lfHold + 0.3) this.flickT = this.S.tick / 120; q.soft = q.t < P.lfHold; if (q.t < 0.16) out.jump = true; else if (q.t < P.lfHold) { const e = sub(this.ballP, c.p); out.pitch = clamp(-c.f[2] * 3 + clamp(dot(flat(e), c.f) / 90, -0.4, 0.4), -1, 1); out.roll = clamp(-c.r[2] * -3, -1, 1); } else if (q.t < P.lfHold + 0.04) { if (!q.cnt) { q.cnt = 1; const b = sub(this.ballP, c.p); if (len(b) > P.flNear || b[2] < 20) { this.seq = null; return false; } this.will('lateflick', 0.45); } out.jump = true; out.pitch = -q.fx; out.yaw = q.rx; } else out.pitch = -q.fx * 0.2; if (q.t > P.lfHold + 0.7 || (c.onGround && q.t > 0.5)) this.seq = null; return true;
    }
    if (q.kind === 'flick') { // the ball on the roof: up with it, then a flip through it (a musty flick: nose up first, then backwards)
      const J = q.musty ? 0.17 : 0.1; out.throttle = 1; if (q.t < 0.3) this.flickT = this.S.tick / 120; if (!q.cnt && q.t > 0.15) { q.cnt = 1; this.did(q.br ? 'breezi' : q.musty ? 'musty' : 'flick'); } if (q.musty && q.br == null) q.br = Math.random() < P.breezi ? (Math.random() < 0.5 ? -1 : 1) : 0; this.flickKind = q.br ? 'breezi' : q.musty ? 'musty' : 'flick';
      if (q.t < J) { out.jump = true; if (q.musty) out.pitch = q.t > 0.05 ? 1 : 0; if (q.br) out.roll = q.br; } else if (q.t < J + 0.035) { out.jump = false; if (q.musty) out.pitch = 0.5; }
      else if (q.t < J + 0.075) { out.jump = true; out.pitch = -q.fx; out.yaw = q.rx; } else if (q.t < 0.8) { out.pitch = -q.fx * 0.2; } else this.seq = null;
      if (c.onGround && q.t > 0.5) this.seq = null; return true;
    }
    if (q.kind === 'airshow') { // a turn in free flight, then the flip into the ball
      const M = SHOW[q.way], rel = sub(this.ballP, c.p); out.throttle = 1; out.boost = false; q.ang = (q.ang || 0) + len(c.w) * dt * 57.3;
      if (!q.fl) { if (M.sp) { out.pitch = M.sp[0]; out.yaw = M.sp[1] * q.dir; out.roll = M.sp[2] * q.dir; } if (len(rel) > P.shLose) { this.seq = null; return false; } if ((M.hang ? q.t > M.hang : q.ang > M.ang * (q.k || 1)) && len(rel) < P.shHit) { if (!q.flip) { this.will(q.way, 0.9); this.seq = null; if (GOAL_Y - this.sign * this.ballP[1] > P.shOn && c.p[2] > 420) { this.carry = { t: 1, nm: 1, shF: 1, plan: 'reset' }; return false; } /* (from far out he carries on with it) */ const a = this.closeStrike(this.S, c); if (a) { a.finish = true; this.aer = a; } return false; } q.fl = q.t; const f = norm(flat(c.f)), h = norm(add(norm(flat(rel)), mul([0, this.sign, 0], 0.5))); q.fx = dot(h, f); q.rx = dot(h, [-f[1], f[0], 0]); this.resetFlipT = this.S.tick / 120; this.resetN = this.airResets || 1; this.will(q.way, 0.4); } else if (q.t > M.T * (q.k || 1) + 0.35) { this.seq = null; return false; } }
      if (q.fl) { const e = q.t - q.fl; out.jump = e < 0.04; if (e < 0.06) { out.pitch = -q.fx; out.yaw = q.rx; out.roll = 0; } else { out.pitch = -q.fx * 0.15; out.yaw = out.roll = 0; } if (e > 0.45 || c.onGround) this.seq = null; } return true;
    }
    if (q.kind === 'airtrick') { // in the middle of an air dribble: a backflip that pops the ball on, or a stall (roll against yaw)
      out.boost = false; out.jump = q.t < 0.04; out.throttle = 1; if (q.t < 0.05) { out.pitch = q.st ? 0 : 1; out.yaw = q.st ? 1 : 0; out.roll = q.st ? -1 : 0; } if (q.t > (q.st ? 0.35 : 0.5) || c.onGround) this.seq = null; return true;
    }
    if (q.kind === 'turtle') { // up, onto the roof, and the ball comes down on the wheels: a flip off the floor
      if (q.t < 0.1) out.jump = true; else if (!c.onBall && !q.up) { const n = global.RLU.reorient(c, global.RLU.lookAt(q.f0 || (q.f0 = norm(flat(c.f))), [0, 0, -1]), q.ro || (q.ro = {}), dt); out.pitch = n.pitch; out.yaw = n.yaw; out.roll = c.p[2] > 60 || c.u[2] > -0.6 ? n.roll : 0; if (q.t < 0.3 && Math.abs(out.roll) < 0.5) out.roll = 1; }
      const b = sub(this.ballP, c.p), near = len(b) < 165 && c.u[2] < -0.6 && q.t > 0.35; if (!q.up && near && (c.wheels > 2 || c.onGround || c.hitTick >= this.S.tick - 3)) { q.up = q.t; this.did('turtle'); }
      if (q.up) { const e = q.t - q.up; out.jump = e < 0.05; if (e < 0.05) { const g = this.sign, f = norm(flat(c.f)); out.pitch = -(f[1] * g); out.yaw = 0; } if (e > 0.6) this.seq = null; } if (q.t > 2.3 || (c.onGround && !near && q.t > 0.6 && c.u[2] > 0.5)) this.seq = null; return true;
    }
    if (q.kind === 'airflip') { // a flip in the air into the ball: one press with the stick toward it, then let it play out
      out.boost = false; out.jump = q.t < 0.04; if (q.t < 0.06) { out.pitch = -q.fx; out.yaw = q.rx; } else out.pitch = -q.fx * 0.15; out.throttle = 1;
      if (q.t > 0.5 || c.onGround) this.seq = null;
      return true;
    }
    if (q.kind === 'walloff') { // off the wall after the ball: a held jump, the nose round to where it goes, and on into the carry
      out.throttle = 1; out.jump = q.t < P.waJump; if (!c.onGround && q.t > 0.05) { const e = norm(add(sub(this.ballP, c.p), mul(q.dir, 120))), rr = global.RLU.reorient(c, global.RLU.lookAt(norm(add(e, [0, 0, 0.25])), [0, 0, 1]), q.ro || (q.ro = {}), dt); out.pitch = rr.pitch; out.yaw = rr.yaw; out.roll = rr.roll; out.boost = c.boost > 0 && dot(c.f, e) > 0.7; }
      if (q.t > P.waT) { this.seq = null; if (!c.onGround) this.carry = { t: 0 }; } return true;
    }
    if (q.kind === 'gpinch') { // onto the ball from above: a jump, the nose down, and the flip that squeezes it against the floor
      out.throttle = 1; out.boost = c.boost > 0; out.jump = q.t < P.gpHold; if (q.at > 5 && q.t > P.gpHold + 0.05 && len(sub(this.ballP, c.p)) < P.gpD) q.at = q.t; if (q.t >= q.at && q.t < q.at + 0.05) out.jump = true; if (q.t > 0.05) out.pitch = c.f[2] > -0.35 ? -P.gpNose : 0.2; if (q.t >= q.at) { out.pitch = q.t < q.at + 0.1 ? -1 : -0.2; out.yaw = q.t < q.at + 0.06 ? clamp(dot(norm(flat(sub(this.ballP, c.p))), c.r) * 1.5, -0.6, 0.6) : 0; }
      if (q.t > 1.1 || (c.onGround && q.t > 0.4)) this.seq = null; return true;
    }
    if (q.kind === 'wave') { out.jump = q.t < 0.035; out.pitch = q.t < 0.05 ? -q.fx : 0; out.yaw = q.t < 0.05 ? q.rx : 0; out.throttle = 1; if (q.t > 0.12 && (c.onGround || q.t > 0.5)) this.seq = null; return true; }
    if (q.kind === 'hoodpop') { // the ball on the roof, a held jump with the nose coming up under it, and on with it in the air
      out.throttle = 1; out.jump = q.t < 0.2; out.pitch = q.t > 0.04 && c.f[2] < P.hpNose ? P.hpPitch : 0; out.boost = c.f[2] > P.hpNose * 0.75 && c.boost > 0; this.hoodT = this.S.tick / 120;
      if (q.t > P.hpT) { this.seq = null; if (!c.onGround) this.carry = { t: 0 }; } return true;
    }
    if (q.kind === 'walljump') { out.jump = q.t < 0.12; out.throttle = 1; if (q.t > 0.15) this.seq = null; return true; } // a jump off the wall (then the air recovery lands it)
    if (q.kind === 'halfflip') {
      // the half-flip: back up, jump, backflip, cancel it (stick forward) and air-roll upright - facing the other way
      if (!q.f0) { q.f0 = norm(flat(c.f)); this.did('halfflip'); }
      // back up only while the car still rolls forward (a half-flip goes backwards), then the flip on a fixed clock
      if (q.go == null) { if (dot(c.v, c.f) > 50 && q.t < 0.4) { out.throttle = -1; return true; } q.go = q.t; }
      const t1 = q.go, t2 = t1 + P.hfJump, t3 = t2 + P.hfGap, t4 = t3 + 0.04, tc = t4 + P.hfCancel - 0.26;
      if (q.t < t1) { out.throttle = -1; }
      else if (q.t < t2) { out.jump = true; out.throttle = -1; }
      else if (q.t < t3) { out.jump = false; }
      else if (q.t < t4) { out.jump = true; out.pitch = 1; }
      else if (q.t < tc) { out.pitch = -1; out.roll = q.roll; out.throttle = 1; } // the cancel (stick forward) with the air roll started
      else {
        // then turn the rest of the way in the air: wheels down, nose the way we came from (the air-turn controller)
        const back = mul(q.f0, -1), T = global.RLU.lookAt(back, [0, 0, 1]), r = global.RLU.reorient(c, T, q.ro || (q.ro = {}), dt);
        out.pitch = r.pitch; out.roll = r.roll; out.yaw = r.yaw; out.throttle = 1;
        out.boost = c.boost > 0 && c.u[2] > 0.8 && dot(c.f, back) > 0.85;
      }
      if ((q.t > 0.5 && c.onGround) || q.t > 1.8) this.seq = null;
      return true;
    }
    if (q.kind === 'reverse') { // backing out of a wall / the net, turning round
      out.throttle = -1; out.steer = q.steer; out.boost = false;
      if (q.t > 0.75) this.seq = null;
      return true;
    }
    if (q.kind === 'jumpshot') {
      // a jump (held) to meet a bouncing ball, then a dodge into it when it is close
      out.jump = q.t < 0.2 || (q.dbl && q.t > 0.24 && q.t < 0.29); out.throttle = q.coast ? 0 : 1; // (coast: keep the velocity the jump was planned with)
      // in the air before the flip: yaw the nose onto the ball (air steering), and flip toward it
      const toB = this.ballP ? sub(this.ballP, c.p) : c.f, yawErr = Math.atan2(dot(toB, c.r), dot(toB, c.f));
      if (q.t > 0.05 && !q.flipped) out.yaw = clamp(yawErr * 3, -1, 1);
      if (q.dbl && q.t > 0.22 && q.t < 0.3) { out.yaw = 0; out.pitch = 0; out.roll = 0; } // stick centred: the second press is a jump, not a dodge
      if (q.t > 0.2 && !q.flipped && q.dodgeAt && q.t >= q.dodgeAt && P.ogGuard && this.S && this.ownGoalRisk(this.S) && !this.ballGoingIn()) q.flipped = true; // no flip that would put it in our net
      if (q.t > 0.2 && !q.flipped && q.dodgeAt && q.t >= q.dodgeAt) { out.jump = true; out.pitch = -1; out.yaw = clamp(yawErr * 2.5, -1, 1); q.flipped = true; }
      if (q.up && q.t > (q.dbl ? 0.32 : 0.22) && !c.onGround && this.ballP && this.ballP[2] > c.p[2] + 30 && len(sub(this.ballP, c.p)) < P.carryCatch) { this.seq = null; this.carry = { t: 0 }; return false; }
      if (q.t > 1.3 || (c.onGround && q.t > 0.3)) this.seq = null;
      return true;
    }
    return false;
  };

  // ---------- decisions ----------
  /**
   * The ceiling shot. On the side wall with the ball and nobody near: the touch lobs the ball infield, the car drives on up
   * the wall and along the ceiling, lets itself drop, and meets the ball in front of their goal with a flip still in hand.
   * Returns the ball's velocity for the lob, or null when it is not on.
   */
  Bot.prototype.startCeil = function (S) {
    if (!P.ceil || this.ceil) return null; const c = S.cars[this.i], g = this.sign, b = S.ball.p, sx = Math.sign(c.p[0]);
    if (!c.onGround || Math.abs(c.u[0]) < 0.75 || c.p[2] < 220 || c.p[2] > 1300 || Math.abs(c.p[0]) < 3900 || c.boost < P.ceilBoost || c.f[2] < -0.3) return null;
    const gd = GOAL_Y - g * b[1]; if (gd < 2100 || gd > 7600 || (!this.wall && Math.random() > odds(P.ceilChance, this.sk.q.wal)) || S.cars.some((q) => q.team !== c.team && !q.demoed && len(sub(q.p, b)) < (this.wall ? P.ceilNear : P.ceilOpp))) return null;
    const T = (2044 - c.p[2]) / clamp(dot(c.v, c.f) * P.ceilVk + Math.max(0, c.boost - P.ceilKeep) * 12, 800, P.ceilV) + 0.4 + P.ceilFall, // (how long this car will need to get up there and fall)
      vy = clamp(g * c.v[1], P.ceilVy, 1400), y = clamp(g * b[1] + vy * T * 0.9, g * b[1] + 700, GOAL_Y - 1700), meet = [sx * P.ceilX, g * y, P.ceilZ], now = S.tick / 120;
    this.ceil = { at: now + T, meet, sx, t0: now, was: 0 }; this.ceils = (this.ceils || 0) + 1; this.did('ceiling'); this.aer = null; this.drib = null; this.carry = null; this.seq = null; this.wall = null;
    return [(meet[0] - b[0]) / T, (meet[1] - b[1]) / T, (meet[2] - b[2] + 325 * T * T) / T];
  };
  /** The other way off the wall: a soft touch infield and up, a jump after it, and the ball carried through the air to the goal. */
  Bot.prototype.startWallAir = function (S) {
    if (!P.wallAir || this.ceil || this.carry) return null; const c = S.cars[this.i], g = this.sign, b = S.ball.p, sx = Math.sign(c.p[0]);
    if (!c.onGround || Math.abs(c.u[0]) < 0.75 || c.p[2] < 260 || c.p[2] > 1250 || Math.abs(c.p[0]) < 3900 || c.boost < P.waBoost || c.f[2] < -0.2) return null; const gd = GOAL_Y - g * b[1];
    if (gd < 2300 || gd > 6800 || S.cars.some((q) => q.team !== c.team && !q.demoed && len(sub(q.p, b)) < P.waOpp)) return null;
    const dir = norm([-sx * Math.abs(b[0]) * 0.85, g * gd, 0]); this.seq = { kind: 'walloff', t: 0, dir }; this.wallAirs = (this.wallAirs || 0) + 1; this.did('wallair'); this.wall = this.aer = this.drib = null; this.wallAirT = S.tick / 120;
    return [-sx * P.waOut, clamp(c.v[1] + g * P.waFwd, -1700, 1700), clamp(c.v[2] + P.waUp, 250, Math.sqrt(1300 * Math.max(200, 1750 - b[2])))]; // (as fast as the car comes off the wall, a touch more forward and up)
  };
  /**
   * Taking the ball up the wall, the way into a ceiling shot: out wide with room around him, he pushes it at the side wall at
   * an angle, follows it up with the wheels on the wall, and the touch up there is the lob (startCeil).
   */
  Bot.prototype.tryWall = function (S, c) {
    if (!P.ceil || !P.wallUp || !c.onGround || c.boost < P.wuBoost || c.u[2] < 0.95) return false; const now = S.tick / 120; if (this.wuAt != null && now >= this.wuAt && now - this.wuAt < 1) return false;
    const b = S.ball.p, g = this.sign, gd = GOAL_Y - g * b[1], sx = Math.sign(b[0]); if (Math.abs(b[0]) < P.wuX || gd < 3600 || gd > 8200 || b[2] > 260 || Math.abs(S.ball.v[2]) > 500 || g * S.ball.v[1] < -900) return false;
    const e = flat(sub(b, c.p)), d = len(e); if (d > 1500 || g * e[1] < -100 || sx * e[0] < -500) return false; if (S.cars.some((q) => q.team !== c.team && !q.demoed && len(sub(q.p, b)) < P.wuOpp)) return false;
    this.wuAt = now; if (Math.random() > P.wallUp) return false; this.wall = { t0: now, sx }; this.walls = (this.walls || 0) + 1; this.drib = null; this.aer = null; this.seq = null; return true;
  };
  /**
   * The Kuxir pinch: a ball at the foot of the side wall, he comes at it from the middle at speed, jumps and flips into it, and
   * squeezes it between car and wall. (What a real squeeze does to the ball is in touchHelp.)
   */
  Bot.prototype.tryPinch = function (S, pred, c) {
    if (!P.pinch || !c.onGround || c.u[2] < 0.95) return false; const now = S.tick / 120; if (this.pnAt != null && now >= this.pnAt && now - this.pnAt < 1.2) return false;
    const g = this.sign, sx = Math.sign(S.ball.p[0]); if (Math.abs(S.ball.p[0]) < 3300 || S.ball.p[2] > 500) return false;
    const v = clamp(len(c.v) + 250, 1100, MAXV); let hit = null; for (let t = 0.2; t < 1.5; t += 0.05) { const q = ballAt(S, pred, t).p; if (Math.abs(q[0]) < P.pnX || q[2] > 330) continue; const d = len(flat(sub(q, c.p))) - 130; if (d < v * t) { hit = { t, q, d }; break; } }
    if (!hit) return false; const e = flat(sub(hit.q, c.p)), n = norm(e), gd = GOAL_Y - g * hit.q[1];
    if (hit.d < 350 || hit.d > 1700 || sx * n[0] < 0.5 || g * n[1] < -0.25 || dot(norm(flat(c.f)), n) < 0.55 || gd < 1800 || gd > P.pnMaxD || (len(c.v) < 900 && c.boost < 20)) return false;
    if (S.cars.some((q) => q.team !== c.team && !q.demoed && len(sub(q.p, hit.q)) < Math.min(700, hit.d))) return false;
    this.pnAt = now; if (Math.random() > odds(P.pinch, this.sk.q.wal) * this.sk.k.wal) return false; this.pin = { t0: now, sx, at: now + hit.t }; this.pinTries = (this.pinTries || 0) + 1; this.drib = this.aer = this.seq = null; return true;
  };
  /** A ball on the floor right ahead with their goal behind it, closing fast: worth a ground pinch instead of a plain hit? */
  Bot.prototype.tryGround = function (S, pred, c) {
    if (!P.gpinch || !c.onGround || c.u[2] < 0.98 || this.seq || S.ball.p[2] > 125 || Math.abs(S.ball.v[2]) > 180) return false; const g = this.sign, b = S.ball.p, e = flat(sub(b, c.p)), d = len(e), n = norm(e), gd = GOAL_Y - g * b[1], cl = dot(sub(c.v, S.ball.v), n), t = (d - 150) / Math.max(1, cl);
    if (cl < P.gpClose || t > P.gpLead || t < P.gpLead - 0.14 || gd < 1500 || gd > 7500 || dot(n, norm(flat(c.v))) < 0.97 || dot(n, norm(sub([clamp(b[0] * 0.3, -500, 500), g * GOAL_Y, 0], [b[0], b[1], 0]))) < P.gpLine) return false;
    const now = S.tick / 120; if (this.gpAt != null && now >= this.gpAt && now - this.gpAt < 1) return false; this.gpAt = now; if (Math.random() > odds(P.gpinch, this.sk.q.chl) * this.sk.k.chl) return false;
    this.seq = { kind: 'gpinch', t: 0, at: 9 }; this.gpTries = (this.gpTries || 0) + 1; return true;
  };
  Bot.prototype.pinchPlay = function (S, pred, c, out, dt) {
    const K = this.pin, now = S.tick / 120, b = S.ball.p, e = sub(b, c.p), d = len(e), rel = dot(sub(c.v, S.ball.v), norm(e)); this.dbg = 'pinch'; this.seq = null;
    if (K.j == null) {
      if (now - K.t0 > 2 || b[2] > 420 || Math.abs(b[0]) < 3500 || !c.onGround || (K.sx * e[0] < 0 && d > 250)) { this.pin = null; return false; }
      let t = clamp((d - 130) / Math.max(700, rel), 0.03, 1.4); for (let i = 0; i < 2; i++) t = clamp((len(sub(ballAt(S, pred, t).p, c.p)) - 130) / Math.max(800, len(c.v)), 0.03, 1.4);
      const q = ballAt(S, pred, t).p; this.driveTo(c, [q[0], q[1] - this.sign * P.pnBehind, 17], MAXV, out, false); this.seq = null; out.jump = false;
      if (t < P.pnJump && Math.abs(q[0]) > P.pnX - 60) K.j = 0; else return true;
    }
    K.j += dt; out.throttle = 1; out.boost = c.boost > 0; const f = norm(flat(c.f)), l = norm(flat(e)); out.jump = K.j < 0.05 || (K.j > P.pnFlip && K.j < P.pnFlip + 0.05);
    if (K.j > P.pnFlip) { out.pitch = -dot(l, f); out.yaw = dot(l, [-f[1], f[0], 0]); } if (K.j > 0.75 || (c.onGround && K.j > 0.4)) this.pin = null; return true;
  };
  Bot.prototype.canCeil = function (S, c, K) {
    const now = S.tick / 120, b = S.ball.p, gd = GOAL_Y - this.sign * K.p[1]; if (this.wtAt != null && now >= this.wtAt && now - this.wtAt < 1.5) return false;
    if (gd < 2300 || gd > 7600 || Math.abs(b[0]) < 3300 || len(sub(b, c.p)) > 1900 || this.sign * (K.p[1] - c.p[1]) < 100 || S.cars.some((q) => q.team !== c.team && !q.demoed && len(sub(q.p, K.p)) < P.wtOpp)) return false;
    this.wtAt = now; return Math.random() < odds(P.wallTake, this.sk.q.wal);
  };
  Bot.prototype.upWall = function (S, pred, c, out) {
    const K = this.wall, now = S.tick / 120, b = S.ball.p, g = this.sign, e = sub(b, c.p); this.dbg = 'wall-up'; this.seq = null;
    if (Math.abs(b[0]) > 3850) K.on = 1; const dm = len(e), opp = S.cars.some((q) => { if (q.team === c.team || q.demoed) return false; const d = len(sub(q.p, b)); return d < P.wuNear && d < dm - 80; }); // (one who gets there first)
    if (now - K.t0 > 4.5 || opp || len(e) > 2200 || (K.on && Math.abs(b[0]) < 3300) || (K.on && b[2] < 200 && S.ball.v[2] < -100) || GOAL_Y - g * b[1] < 2100 || (!c.onGround && (K.air = (K.air || 0) + 1) > 40)) { this.wall = null; return false; }
    if (c.onGround) K.air = 0;
    if (Math.abs(b[0]) < 3500 && c.u[2] > 0.95 && b[2] < 260) { // the push: through the ball at the wall, half forward
      const t = clamp((len(e) - 130) / Math.max(700, dot(c.v, norm(e)) + 300), 0, 1.5), q = ballAt(S, pred, t).p, dr = norm([K.sx, g * P.wuFwd, 0]), back = clamp(len(flat(sub(q, c.p))) * 0.45, 60, 450);
      if (len(flat(e)) < 1200 && this.closeIn(S, pred, c, dr, out, false)) { this.seq = null; this.dbg = 'wall-up'; out.jump = false; if (c.boost < P.wuSave) out.boost = false; return true; }
      this.driveTo(c, sub([q[0], q[1], 17], mul(dr, back)), 1750, out, c.boost < P.wuSave); this.seq = null; out.jump = false; return true;
    }
    // it is on its way up: after it, wheels on the wall, meeting it from below and behind
    const v = Math.max(900, len(c.v)); let t = clamp(len(e) / v, 0, 1.6); for (let i = 0; i < 3; i++) t = clamp((len(sub(ballAt(S, pred, t).p, c.p)) - 120) / v, 0.02, 1.6);
    const q = ballAt(S, pred, t).p; this.seq = { kind: 'none', t: 0 }; this.driveTo(c, [K.sx * 4096, q[1] - g * P.wuLead, Math.max(q[2] - 20, 300)], MAXV, out, c.boost < P.wuSave || dot(c.v, c.f) > 1700); this.seq = null; out.jump = false; return true;
  };
  Bot.prototype.ceilShot = function (S, pred, c, out, dt) { // (a planned double tap uses the second half of it: up there, waiting for the ball to come off the backboard)
    const K = this.ceil, now = S.tick / 120, g = this.sign; this.dbg = K.tap ? 'double-tap' : 'ceiling';
    if (c.u[2] < -0.6 && c.p[2] > 1850) K.was = 1; K.air = c.onGround ? 0 : (K.air || 0) + dt;
    if (!K.fall) {
      const left = K.at - now; if (now - K.t0 > 3 || left < 0.3 || len(sub(ballAt(S, pred, left).p, K.meet)) > 700) { this.ceil = null; return false; } // somebody else has touched it, or it took too long
      if (K.air > 0.12) { if (!K.was) { this.ceil = null; return false; } K.fall = now; this.ceilT = now; } // (wheels don't hold on the ceiling: it lets go by itself, the flip still there)
      else { this.driveTo(c, [K.sx * (c.p[2] > 1500 ? 3000 : 4096), K.meet[1] - g * P.ceilBack, c.p[2] > 1500 ? 2044 : 2400], MAXV, out, false); this.seq = null; out.boost = c.boost > P.ceilKeep && dot(c.v, c.f) < 1700 && c.f[2] > 0.2; out.throttle = 1; out.jump = false; return true; }
    }
    if (K.tap && S.cars.some((q, j) => j !== this.i && q.hitTick / 120 > K.fall)) { this.ceil = null; return false; }
    // falling: where can it meet the ball with the least push, coming from behind it?
    if (c.onGround || now - K.fall > 2.2 || c.hasFlipped || S.ball.p[2] < 200) { this.ceil = null; return false; }
    let best = null; for (let t = 0.04; t < 1.7; t += 0.04) {
      const bq = ballAt(S, pred, t), b = bq.p; if (b[2] < 260) break; if (K.tap && g * bq.v[1] > 150) continue; // (still on its way to the backboard)
      const d = norm(sub([clamp(b[0] * 0.25, -550, 550), g * GOAL_Y, 380], b)), hp = sub(b, mul(d, P.ceilOff)), miss = sub(hp, add(add(c.p, mul(c.v, t)), [0, 0, -0.5 * G * t * t])), need = 2 * len(miss) / (t * t), cost = need / P.ceilNeed + t * P.ceilEarly + Math.max(0, 0.6 - dot(norm(sub(b, c.p)), d)) * 2 + (K.tm != null ? Math.abs(now + t - K.tm) * 0.8 : 0);
      if (!best || cost < best.cost) best = { cost, t, d, hp, miss, need };
    }
    if (!best || best.need > 6000) { this.ceil = null; return false; }
    K.tm = now + best.t; K.hp = best.hp; K.tRem = best.t;
    const nose = best.t > 0.45 && best.need > 200 ? norm(add(norm(best.miss), mul(best.d, 0.35))) : best.d, r = global.RLU.reorient(c, global.RLU.lookAt(nose, [0, 0, 1]), K.ro || (K.ro = {}), dt);
    out.pitch = r.pitch; out.yaw = r.yaw; out.roll = r.roll; out.throttle = 1; out.jump = false; out.boost = c.boost > 0 && best.need > 150 && dot(c.f, norm(best.miss)) > 0.5;
    // the flip that was saved up there, into the ball
    this.gotReset = 0; if (this.flipShot(S, c, 0, out)) { this.ceil = null; if (K.tap) this.tapFlips = (this.tapFlips || 0) + 1; else this.ceilFlips = (this.ceilFlips || 0) + 1; return true; }
    return true;
  };
  /**
   * The ground dribble: a ball coming down close by, nobody of theirs near - the car gets under it, takes it on the roof and
   * drives at their goal with it. When someone comes, or the goal is in range: a jump and a flip through the ball, a flick.
   * (Balancing the ball is finger work: the ball gets a small push toward the middle of the roof, see airAssist.)
   */
  Bot.prototype.tryDribble = function (S, pred, c) {
    if (!P.drib || (this.passT != null && S.tick / 120 - this.passT < 1.5) || !c.onGround || c.u[2] < 0.95 || S.kickoffPhase || this.sk.s < 0.2) return false; const now = S.tick / 120; if (now < (this.dbCd || 0) || (this.dbN = (this.dbN || 0) + 1) % 4) return false;
    const g = this.sign, d0 = len(flat(sub(S.ball.p, c.p))); if (d0 > 1900) { this.wantDrib = Math.random() < odds(P.dbChance, this.sk.q.drb) * (S.cars.length < 3 ? 0.6 : 1); return false; } if (this.wantDrib === false) return false;
    const dq = this.sk.q.drb, lk = clamp(dq * P.dbEasy, 0.8, 1.9); // a dribbler finds a way to get the ball onto his roof where others would just hit it
    for (const q of pred) {
      if (q.t < 0.12) continue; if (q.t > 1.4 * Math.sqrt(lk)) break; if (q.p[2] < 115 - 14 * (lk - 1) || q.p[2] > 200 + 50 * (lk - 1) || q.v[2] > -30 + 60 * Math.max(0, lk - 1) || Math.abs(q.p[0]) > 3500 || GOAL_Y - g * q.p[1] < P.dbMinGoal || g * q.p[1] < -3600) continue;
      const e = flat(sub(q.p, c.p)), need = mul(e, 1 / q.t), n = len(need), bv = flat(q.v); if (n > 2100 || len(bv) > 1700 || g * bv[1] < -350 * lk) continue;
      if (n > 250 && dot(norm(need), norm(flat(c.f))) < 0.87 - 0.12 * Math.max(0, lk - 1)) continue; if (len(sub(need, bv)) > 1200 * lk) continue; if (Math.abs(n - dot(c.v, c.f)) > 250 + 1000 * q.t) continue;
      if (S.cars.some((o) => o.team !== c.team && !o.demoed && len(flat(sub(add(o.p, mul(o.v, q.t * 0.7)), q.p))) < P.dbOpp / lk)) continue;
      this.drib = { at: now + q.t, p: q.p, t: 0, on: 0 }; this.dribs = (this.dribs || 0) + 1; return true;
    }
    return false;
  };
  /** From the ball to the widest gap in their goal: the spot the defenders between are furthest from (seen from the ball). */
  Bot.prototype.gapDir = function (S, c, p) {
    let best = null, bv = -1e9; for (const x of [-560, -280, 0, 280, 560]) { const t = [x, this.sign * GOAL_Y, 0], d = norm(flat(sub(t, p))); let m = 900; for (const o of S.cars) { if (o.team === this.team || o.demoed) continue; const r = flat(sub(add(o.p, mul(o.v, 0.4)), p)), al = dot(r, d); if (al > 150 && al < len(flat(sub(t, p))) + 200) m = Math.min(m, Math.abs(r[0] * d[1] - r[1] * d[0])); } const v = m - Math.abs(x) * 0.35 - Math.abs(Math.atan2(dot(d, c.r), dot(d, c.f))) * P.gapTurn; if (v > bv) { bv = v; best = d; } } return best;
  };
  /**
   * Seeing it before doing it: a move is played through in an arena of its own - from exactly where he, the ball and the two nearest defenders are now, on the
   * same physics - and he goes for it when it goes in. What the others really do is theirs: they are only imagined to carry on as they are.
   * go(ghost) gives his double the move; done(ghost, S) says when that is a success without a goal (a flip reset won).
   */
  Bot.prototype.imagine = function (S, go, ticks, done) {
    const M = this.mind; if (!M || !M.phys || !P.mindOn) return false; const ph = M.phys, t = this.sign, me = S.cars[this.i]; if (!M.ready) { ph.newMatch(1, 2, 1); M.ready = true; } M.n = (M.n || 0) + 1;
    const T = (a) => [a[0] * t, a[1] * t, a[2]], put = (j, c) => ph.setCar(j, { p: T(c.p), f: T(c.f), r: T(c.r), u: T(c.u), v: T(c.v), w: T(c.w), boost: c.boost }); // (turned so that he always attacks the same way)
    const foes = S.cars.filter((q) => q.team !== this.team && !q.demoed && this.sign * (q.p[1] - S.ball.p[1]) > -300).sort((a, b) => len(sub(a.p, S.ball.p)) - len(sub(b.p, S.ball.p))).slice(0, 2); ph.goal(); ph.fresh(); put(0, me);
    for (let j = 1; j < 3; j++) { const q = foes[j - 1]; if (q) put(j, q); else ph.setCar(j, { p: [j === 1 ? 3300 : -3300, -4300, 17], f: [0, -1, 0], r: [1, 0, 0], u: [0, 0, 1], v: [0, 0, 0], boost: 0 }); } ph.setBall(T(S.ball.p), T(S.ball.v), T(S.ball.w));
    const g = this.ghost || (this.ghost = new Bot(0, 0, 80)); g.sk = this.sk; g.name = this.name; g.mind = null; g.seq = g.aer = g.carry = g.drib = g.ceil = g.wall = g.pin = g.rs = g.pend = g.lastOut = null; g.past = []; g.mechQ = []; g.gotReset = 0; g.airResets = this.airResets || 0; g.flickT = g.flickS = g.resetFlipT = null; g.helped = -1; g.resetSty = this.resetSty; g.strike = 0; go(g);
    const team = [g, M.d1 || (M.d1 = new Bot(1, 1, 50)), M.d2 || (M.d2 = new Bot(2, 1, 50))], path = {}; let hit = -1, ok = false; const h0 = ph.read().cars[0].hitTick;
    for (let k = 0; k < ticks; k++) {
      const s = ph.read(), c = s.cars[0]; s.kickoffPhase = false; if (c.onGround && k > 40 && c.wheels > 2 && len(sub(s.ball.p, c.p)) > 170) break; if (g.carry && s.ball.p[2] < 120) break;
      if (g.strike) { g.strike = 0; g.S = s; g.ballP = s.ball.p; const a = g.closeStrike(s, c); if (!a) return false; a.finish = true; g.aer = a; } const pred = g.seq ? [{ t: 0, p: s.ball.p, v: s.ball.v }] : g.carry || g.aer ? readPath(ph, s, path) : null; if (!pred) { if (hit < 0 && k > 30) break; }
      const o = pred ? g.think(s, pred, 'attack', 1 / 120) : { throttle: 1 }; ph.control(0, o); ph.control(1, foes[0] && foes[0].onGround ? { throttle: 0.5 } : {}); ph.control(2, foes[1] && foes[1].onGround ? { throttle: 0.5 } : {});
      if (g.seq || g.carry || g.aer) airAssist(ph, team, s, 1 / 120); ph.step(1); const A = ph.read(); touchHelp(ph, team, A, false);
      if (ph.goal() === 0) { ok = true; break; } if (done && done(g, A)) { ok = true; break; } const q = g.seq, fired = !done && ((q && (q.fl || q.kind === 'airflip')) || (!q && !g.carry)); /* (or on the way through it) */ if (fired && hit < 0 && A.cars[0].hitTick > h0 && A.cars[0].hitTick >= A.tick - 2) hit = k;
      if (!done && hit >= 0 && k - hit === 12) { ok = ph.predict(66, 4).some((b) => b.p[1] > GOAL_Y + 40 && Math.abs(b.p[0]) < 850 && b.p[2] < 620); break; }
    }
    return ok;
  };
  /** What has been done in this match already comes to mind less often. */
  Bot.prototype.fancy = function (l) { const s = (this.mind && this.mind.seen) || {}, w = l.map((x) => x[1] / (1 + 1.5 * (s[x[2] || x[0]] || 0))); let r = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < l.length; i++) if ((r -= w[i]) <= 0) return l[i][0]; return l[0][0]; };
  /** On the roof, in range: which flick goes in from here? */
  Bot.prototype.seeFlick = function (S, c, gd, dir, ang, now) { // now: no time to wait for the right moment
    const M = this.mind; if (!M || !M.phys || (!now && (S.tick % 4 || Math.random() > P.mindFl * (0.35 + 0.65 * this.sk.k.flk) * clamp(this.sk.q.flk, 0.6, 1.5)))) return null; const way = this.fancy(FLK.map((k) => [k, FL[k].j >= 0.2 ? 0.4 + this.sk.k.flk : 1])), s = { kind: 'flick', way, t: 0, fx: 0.8, rx: clamp(ang * 1.4, -0.75, 0.75), aim: this.gapDir(S, c, S.ball.p), shot: true, dir: Math.random() < 0.5 ? 1 : -1 };
    return this.imagine(S, (g) => { g.seq = Object.assign({}, s, { aim: mul(s.aim, this.sign) }); }, 230) ? s : null;
  };
  /** Up in the air with a flip: which flip, or which turn before it? */
  Bot.prototype.seeFlip = function (S, c, gD) {
    const M = this.mind; if (!M || !M.phys || S.tick % 3 || gD > P.mindGd || gD < 400 || len(sub(S.ball.p, c.p)) > P.mindNear || Math.random() > P.mindAir * (0.3 + 0.7 * (this.gotReset ? this.sk.k.rst : this.sk.k.aer))) return null; const sty = this.resetSty;
    const w = this.fancy([['flip', 5, '-'], ['twister', 1], ['helix', 1], ['loop', 1], ['carousel', 1], ['hesi', 1]]); if (w !== 'flip' && gD < 1500) return null;
    const rb = norm(flat(add(sub(S.ball.p, c.p), mul(sub(S.ball.v, c.v), 0.18)))), tg = norm(flat(sub([(Math.random() - 0.5) * 1200, this.sign * GOAL_Y, 0], S.ball.p))), mx = Math.random(), wd = add(mul(rb, 0.25 + mx), mul(tg, 1.1 - mx)); // (toward the ball and toward the goal, some way between)
    const a = Math.atan2(wd[1], wd[0]) + (Math.random() - 0.5) * 1.1, f = norm(flat(c.f)), fx = Math.cos(a) * f[0] + Math.sin(a) * f[1], rx = -Math.cos(a) * f[1] + Math.sin(a) * f[0];
    const s = w === 'flip' ? { kind: 'airflip', t: 0, fx, rx } : { kind: 'airshow', t: 0, way: w, k: /carousel|hesi/.test(w) ? 1 : [1, 0.8, 0.62, 0.5][Math.floor(Math.random() * 4)], flip: 1, dir: Math.random() < 0.5 ? 1 : -1 };
    const go = (g) => { g.seq = Object.assign({}, s); if (w === 'flip') { g.resetFlipT = 0; g.resetN = 1; } }; if (!this.imagine(S, go, 200)) return null; if (w === 'flip') s.sty = sty; return s;
  };
  Bot.prototype.takeFlip = function (S, c, gD, dt, out) {
    const q = this.seeFlip(S, c, gD); if (!q) return false; this.saw = (this.saw || 0) + 1; this.carry = null; this.aer = null; this.seq = q;
    if (q.kind === 'airflip') { this.resetFlipT = S.tick / 120; this.resetN = this.airResets || 1; const back = q.fx < -0.6, side = Math.abs(q.rx) > 0.8; if (this.gotReset) { this.resetBack = back; this.resetSide = side; if (side) this.will('airside', 0.4); if (back) this.will('musty', 0.4); } else { this.resetFlipT = null; if (side || back) { this.airFl = back ? 'airmusty' : 'airside'; this.airFlT = S.tick / 120; this.will(this.airFl, 0.4); } } }
    this.runSeq(c, dt, out); return true;
  };
  /** Carrying it, no flip left: a turn in mid-air and then through the ball with the boost - or straight through it? */
  Bot.prototype.seeLate = function (S, c, K, gD) {
    const M = this.mind; if (!M || !M.phys || S.tick % 7 || gD > P.mindGd - 300 || gD < 700 || c.boost < 14 || K.t < 0.12 || Math.random() > P.mindLate * (0.3 + 0.7 * this.sk.k.adr)) return null;
    const w = this.fancy([['strike', 2, '-'], ['twister', 1], ['helix', 1], ['loop', 1]]), s = w === 'strike' ? null : { kind: 'airshow', t: 0, way: w, k: [0.8, 0.62, 0.5][Math.floor(Math.random() * 3)], flip: 0, dir: Math.random() < 0.5 ? 1 : -1 };
    return this.imagine(S, (g) => { if (s) g.seq = Object.assign({}, s); else { g.strike = 1; } }, 210) ? { seq: s } : null;
  };
  /** Carrying the ball in the air: is there a flip reset in it, and which one? */
  Bot.prototype.seeReset = function (S, c, K, gD) {
    const M = this.mind; if (!M || !M.phys || S.tick % 12 || K.rs || this.gotReset || gD < 2300 || gD > 7600 || c.boost < 12 || S.ball.p[2] < 480 || Math.random() > P.mindRs * this.sk.k.rst * clamp(this.sk.q.rst, 0.3, 1.5)) return false; if (S.cars.some((q) => q.team !== c.team && !q.demoed && len(sub(q.p, S.ball.p)) < P.rsOpp)) return false;
    const sty = this.fancy([['plain', 2, 'flipreset'], ['arsenalreset', 1], ['overreset', 1], ['barrelreset', 1], ['twistreset', 1]]); if (!this.imagine(S, (g) => { g.carry = { t: 1, nm: 1, plan: 'reset', shF: 1, rsOk: true, wantRs: sty }; }, 260, (g) => g.gotReset > 0)) return false; K.plan = 'reset'; K.rsOk = true; K.wantRs = sty; K.rsN = 0; return true;
  };
  Bot.prototype.dribble = function (S, pred, c, out, dt) {
    const D = this.drib, now = S.tick / 120, ball = S.ball, g = this.sign, rel = sub(ball.p, c.p), side = len(flat(rel)); D.t += dt;
    if (!D.on && P.turtleK && D.tt === undefined) { D.tt = Math.random() < P.turtleK * clamp(this.sk.q.rst, 0.2, 1.6) && len(flat(ball.v)) < 900 && !S.cars.some((o) => o.team !== c.team && !o.demoed && len(sub(o.p, ball.p)) < 1300); }
    if (!D.on && D.tt && c.onGround) { const L = D.at - now, e = flat(sub(add(D.p, [0, 0, 0]), add(c.p, mul(c.v, Math.min(L, 1.15))))); if (L < 1.12 && L > 0.72 && len(e) < 75 && ball.v[2] < 250) { this.drib = null; this.dbCd = now + 3; this.seq = { kind: 'turtle', t: 0 }; this.turtles = (this.turtles || 0) + 1; return this.runSeq(c, dt, out); } }
    const quit = () => { this.drib = null; this.dbCd = now + 1.2; return false; }; if (!c.onGround || c.u[2] < 0.9) return quit();
    if (!D.on) { // getting under it
      const left = D.at - now; if (left < -0.25 || D.t > 1.7) return quit();
      const q = pred.reduce((m, x) => (Math.abs(x.t - Math.max(0.02, left)) < Math.abs(m.t - Math.max(0.02, left)) ? x : m), pred[0]); if (len(flat(sub(q.p, D.p))) > 260) return quit(); // somebody else got to it
      const e = flat(sub(q.p, c.p)), d = len(e), sp = dot(c.v, c.f), want = clamp(d / Math.max(0.06, left), 0, 2200); this.driveTo(c, add(q.p, mul(norm(flat(q.v)), 60)), want, out, want < 1300); out.handbrake = false; if (this.seq) { this.seq = null; }
      if (left < 0.25) out.throttle = clamp((dot(flat(ball.v), c.f) - sp) / 200 + dot(e, c.f) / 120, -1, 1);
      if (rel[2] > 70 && rel[2] < 210 && side < 135) { D.on = now; this.did('roofdribble'); }
      this.dbg = 'dribble-go'; return true;
    }
    if (side > 190 || rel[2] < 45 || rel[2] > 330) return quit(); // it rolled off
    const goal = [clamp(ball.p[0] * 0.25, -500, 500), g * GOAL_Y, 0], gd = len(flat(sub(goal, c.p))), dir = norm(flat(sub(goal, c.p))), sp = dot(c.v, c.f), on = now - D.on;
    const opp = S.cars.filter((o) => o.team !== c.team && !o.demoed).map((o) => { const e = flat(sub(o.p, c.p)), d = len(e); return { d, close: dot(sub(c.v, o.v), norm(e)), ahead: dot(norm(e), norm(flat(c.f))) }; }), foe = opp.some((o) => o.ahead > 0.2 && (o.d < P.dbFlickD || (o.close > 800 && o.d / o.close < 0.42))) || opp.some((o) => o.d < 420);
    const ang = Math.atan2(dot(dir, c.r), dot(dir, c.f)), rvl = sub(ball.v, c.v);
    if (D.pop == null && on > 0.35) D.pop = Math.random() < odds(P.dbPop, this.sk.q.adr) * (this.sk.q.flk > 1.25 ? 0.3 : 1); // up for an air dribble - or he keeps it on the roof for the flick
    D.lead = D.pop && gd < 6000 && gd > 2300 ? P.hpFwd : sp < P.dbGo && Math.abs(ang) < 0.5 ? P.dbLead : 14; if (D.pop && on > 0.35 && dot(rel, c.f) > P.hpFwd - 18 && side < 85 && rel[2] < 160 && gd > 2300 && gd < 5600 && c.boost > P.hpBst && Math.abs(ang) < 0.45 && !opp.some((o) => o.d < P.hpOpp)) { this.drib = null; this.dbCd = now + 2; this.pops = (this.pops || 0) + 1; this.did('groundpop'); this.seq = { kind: 'hoodpop', t: 0 }; return this.runSeq(c, dt, out); }
    if (on > 0.2 && gd < P.mindGd && gd > 900 && side < P.dbSide && rel[2] < 172 && Math.abs(ang) < 1.1) { let q = this.seeFlick(S, c, gd, dir, ang); if (!q && foe && this.mind && on > 0.25 && !D.saw) { D.saw = 1; for (let k = 0; k < P.mindMany && !q; k++) q = this.seeFlick(S, c, gd, dir, ang, true); } if (q) { this.drib = null; this.dbCd = now + 1.5; this.flicks = (this.flicks || 0) + 1; this.saw = (this.saw || 0) + 1; this.seq = q; return this.runSeq(c, dt, out); } }
    const slip = on > P.dbSlipT && side > P.dbSlip && dot(rvl, rel) > 0; if (on > (foe ? 0.12 : 0.25) && side < P.dbSide && rel[2] < 172 && (foe || slip || (!this.mind || !P.mindOn || gd < P.mindMust) && gd < P.dbRange * clamp(this.sk.q.flk, 0.9, 1.45) && Math.abs(ang) < P.flLine && (sp > P.flFast || gd < P.flLast) && len(flat(rvl)) < P.flCalm || on > P.dbMaxT)) {
      if (gd < P.dbFar && Math.abs(ang) < 1.1) { this.drib = null; this.dbCd = now + 1.5; this.flicks = (this.flicks || 0) + 1; const a = clamp(ang, -0.9, 0.9), l = Math.random(); this.seq = { kind: 'flick', way: l < 0.05 ? 'r180' : l < 0.1 ? 'late' : this.pickFlick(gd < P.flShot && Math.abs(ang) < P.flShotA && dot(flat(c.v), dir) > P.flShotV && len(flat(rvl)) < P.flShotR, foe ? P.flQuick : 0), t: 0, fx: 0.8, rx: clamp(a * 1.4, -0.75, 0.75), aim: gd < P.flShot ? this.gapDir(S, c, ball.p) : dir, shot: gd < P.flShot }; return this.runSeq(c, dt, out); }
      if (foe) return quit();
    }
    out.steer = clamp(clamp(ang, -P.rfTurn, P.rfTurn) * 1.6 - dot(c.w, c.u) * 0.3 + (dot(rel, c.r) + dot(rvl, c.r) * P.rfLd) / P.rfSt, -1, 1); /* (the car is driven under the ball, nobody holds it there) */ const want = Math.max(gd > 3500 ? P.dbSpeed + 200 : P.dbSpeed, gd < P.flRun && Math.abs(ang) < 0.35 && !opp.some((o) => o.ahead > 0.5 && o.d < 900) ? P.flRunV : 0);
    { const x = dot(rel, c.f) - (D.lead || 14) + dot(rvl, c.f) * P.rfLd2; out.throttle = clamp((want - sp) / P.rfV + x / P.rfTh, -1, 1); if (Math.abs(out.throttle) < 0.06) out.throttle = 0.06; out.boost = c.boost > 0 && x > P.rfBst; } this.dbg = 'dribble'; return true;
  };

  /**
   * One tick: returns the controller state. `S` from RLPhys.read, `pred` from RLPhys.predict, `role` from the team plan.
   */
  Bot.prototype.think = function (S, pred, role, dt) {
    const c = S.cars[this.i], out = { throttle: 0, steer: 0, pitch: 0, yaw: 0, roll: 0, jump: false, boost: false, handbrake: false };
    if (c.demoed) { this.seq = null; this.aer = null; return out; }
    const ball = S.ball; this.ballP = ball.p; this.S = S; this.pred = pred; this.svRole = role === 'save' || role === 'guard';
    (this.past = this.past || []).push({ k: S.tick, cp: c.p, cv: c.v, cw: c.w, bp: ball.p, bv: ball.v }); if (this.past.length > 14) this.past.shift();
    // wheels on the ball, up in the air: not a landing but a flip reset - the flight goes on, with a new flip in hand
    if (P.flipReset && c.onGround && c.p[2] > 120) {
      const b = sub(ball.p, c.p), d = len(b);
      if (d < 150 && -dot(b, c.u) > d * 0.6) { c.onGround = false; c.onBall = true; if (!this.gotReset || S.tick - this.gotReset > 40) { this.resets = (this.resets || 0) + 1; this.airResets = (this.airResets || 0) + 1; this.resetHeli = !!(this.carry && this.carry.rs && this.carry.rs.turn > 2.6); if (this.resetHeli) this.helis = (this.helis || 0) + 1; const rq = this.carry && this.carry.rs; this.resetSty = this.resetHeli ? 'helireset' : (rq && rq.sty) || null; if (this.resetSty === 'cabbage') this.resetSty = null; if (this.chT && S.tick / 120 - this.chT.t < 2.2) { this.resetSty = this.chT.k; this.chT = null; } else if (CH[this.resetSty]) this.resetSty = null; this.did(this.resetSty || 'flipreset'); if (this.carry && Math.random() < P.cabK * this.sk.k.rst * (this.resetSty === 'stallreset' ? 1 : 0.22)) this.carry.cab = true; } this.gotReset = S.tick; }
    }
    if (this.pend) { const q = this.pend; if (c.hitTick > q.at + 1 && S.tick > q.at + 2 && !(this.seq && this.seq.soft)) { this.pend = null; this.did(q.k); } else if (S.tick > q.to) { this.pend = null; this.missed = (this.missed || 0) + 1; } }
    if (c.onGround || c.hasFlipped || c.hasDoubleJumped) { if (!c.onBall) this.gotReset = 0; } if (c.onGround && !c.onBall) this.airResets = 0;
    if (this.seq && this.runSeq(c, dt, out)) return out;

    if (this.ceil && this.ceilShot(S, pred, c, out, dt)) return out;
    if (role === 'attack' && !this.aer && !this.carry && !this.drib && !this.wall && !this.ceil && !this.pin && !S.kickoffPhase && this.tryGround(S, pred, c)) { this.runSeq(c, dt, out); return out; }
    if (this.pin ? !S.kickoffPhase : role === 'attack' && !this.seq && !this.aer && !this.carry && !this.drib && !this.wall && !this.ceil && !S.kickoffPhase && this.tryPinch(S, pred, c)) { if (this.pinchPlay(S, pred, c, out, dt)) return out; }
    if (this.wall ? !S.kickoffPhase : role === 'attack' && !this.seq && !this.aer && !this.carry && !this.drib && !S.kickoffPhase && this.tryWall(S, c)) { if (this.upWall(S, pred, c, out)) return out; }
    if (this.carry) { if (c.onGround) this.carry = null; else return this.airCarry(S, c, out, dt, pred); }
    // just popped the ball up: go after it in the air (an aerial, which turns into the carry after the first touch)
    if (!c.onGround && !this.aer && this.popT != null && S.tick / 120 - this.popT < 0.6 && c.boost > 15) {
      const a = this.planAerial(c, pred, S, 1.6, false, true);
      if (a) { a.jumping = false; a.popped = true; this.aer = a; this.popT = null; return this.aerial(S, pred, c, out, dt); }
    }
    { const r = sub(ball.p, c.p), d = len(r), now = S.tick / 120, G2 = this.pg; // pogo
      if (!c.onGround && c.v[2] < -260 && c.p[2] < 420 && c.p[2] > 60 && ball.v[2] < 150 && d < 520 && r[2] > -60 && r[2] < 330 && role !== 'save' && this.sign * r[1] > -120 && c.boost > 12 && !this.seq) { if (!G2 || now - G2.at > 1.5) this.pg = { at: now, go: Math.random() < odds(P.pogo, this.sk.q.adr) }; }
      const Z = this.pg; if (Z && Z.go && !c.onGround && !this.seq && now - Z.at < 1.4) { const h = norm(flat(d > 1 ? r : c.f));
        if (!Z.up) { this.aim(c, norm([h[0], h[1], -0.62]), [0, 0, 1], out); out.throttle = 1; out.boost = false; if ((Z.vz || 0) < -220 && c.v[2] > Z.vz + 200) Z.up = now; Z.vz = c.v[2]; this.dbg = 'pogo'; if (!Z.up) return out; }
        if (Z.up && now - Z.up < 0.9) { if (c.hitTick >= 0 && S.tick - c.hitTick < 4 && now - Z.up > 0.02) { this.did('pogo'); this.pg.go = false; this.carry = { t: 0 }; } else { this.aim(c, norm(add(mul(norm(r), 1), [0, 0, 0.5])), [0, 0, 1], out); out.throttle = 1; out.boost = c.boost > 0 && c.f[2] > 0.1; this.dbg = 'pogo'; return out; } } } }
    if (!c.onGround && !this.aer && !this.seq && role !== 'save' && this.waveDash(c, out)) return out;
    // in the air (not by our own aerial): recover - wheels down, nose where we are going, land on the wheels
    if (!c.onGround && !this.aer) {
      const v = flat(c.v), dir = len(v) > 200 ? norm(v) : flat(c.f);
      this.aim(c, norm([dir[0], dir[1], -0.15]), [0, 0, 1], out);
      out.throttle = 1;
      // near a wall, roof toward the field so the wheels meet the wall
      if (Math.abs(c.p[0]) > 3700 && c.p[2] > 200) this.aim(c, norm([0, dir[1], -0.3]), [-Math.sign(c.p[0]), 0, 0], out);
      return out;
    }
    if (this.aer) return this.aerial(S, pred, c, out, dt);
    if (this.drib) { if (this.dribble(S, pred, c, out, dt)) return out; } else if (role === 'attack' && this.tryDribble(S, pred, c) && this.dribble(S, pred, c, out, dt)) return out;
    this.flipCd = Math.max(0, (this.flipCd || 0) - dt);

    // stuck (pushing a wall or the back of the net, not moving): back out turning round, like a player would
    const spd = len(c.v);
    this.stuckT = c.onGround && spd < 220 && (this.lastThr || 0) > 0.5 && role !== 'kickoff' ? (this.stuckT || 0) + dt : 0;
    if (this.stuckT > 0.6) { this.stuckT = 0; this.startSeq('reverse', { steer: Math.random() < 0.5 ? 1 : -1 }); this.runSeq(c, dt, out); return out; }
    const res = this.decide(S, pred, c, role, out);
    // nobody drives into his own net: brake in time (unless the ball is in there too)
    if (P.homeBrake > 0 && c.onGround && !this.seq && role !== 'kickoff') {
      const dep = GOAL_Y + this.sign * c.p[1], vh = -this.sign * c.v[1]; if (vh > 300 && Math.abs(c.p[0] + c.v[0] * 0.3) < 850 && dep < 1500 && dep - vh * vh / (2 * 3300) < -40 && !(GOAL_Y + this.sign * ball.p[1] < 60)) { res.throttle = -this.sign * dot(c.f, [0, 1, 0]) > 0 ? -1 : 1; res.boost = false; }
    }
    // keep a reserve for the air: on the ground, the last of the boost is not spent on just getting around - only on a save,
    // a race for the ball that is actually close, or a kickoff
    if (res.boost && c.onGround && c.boost < P.airReserve && role !== 'kickoff' && role !== 'save' && !this.seq && !(role === 'attack' && this.oppT != null && Math.abs(this.oppT - (this.myT || 9)) < P.raceT)) res.boost = false;
    this.lastThr = res.throttle;
    return res;
  };
  /** A wave dash: coming down on the floor with a flip in hand, nose up a little, and the flip as the back wheels touch: speed for free. */
  Bot.prototype.waveDash = function (c, out) {
    if (!P.wave || c.v[2] > -60 || c.p[2] > 420 || Math.abs(c.p[0]) > 3600 || Math.abs(c.p[1]) > 4700 || !hasFlip(c) || this.sk.s < 0.3) return false;
    const v = flat(c.v), sp = len(v), dir = sp > 200 ? norm(v) : flat(c.f), al = dot(norm(flat(c.f)), dir); const rb = flat(sub(this.S.ball.p, c.p)), back = [clamp(c.p[0], -900, 900) - c.p[0], -this.sign * 4600 - c.p[1], 0]; // (never by the ball, and only on the way to it or home)
    if (len(rb) < P.waveBall || Math.max(dot(norm(rb), dir), len(back) > 1500 ? dot(norm(back), dir) : -1) < P.waveWay) return false; const cr = P.dashAll ? Math.round(Math.atan2(dir[0] * -norm(flat(c.f))[1] + dir[1] * norm(flat(c.f))[0], al) / 0.7854) : 0; if (sp < 500 || sp > P.waveMax || (!P.dashAll && al < 0.8) || (c.hasJumped && c.airTime > 1.12)) return false;
    const h = c.p[2] - 17, tl = (Math.sqrt(c.v[2] * c.v[2] + 2 * G * Math.max(0, h)) + c.v[2]) / G; if (tl > 0.55) return false;
    if (this.waveAt !== this.airId) { this.waveAt = this.airId = (this.airId || 0) + 1; }
    const q8 = cr * 0.7854, D = norm([dir[0], dir[1], P.waveNose]), U = norm(sub([0, 0, 1], mul(D, D[2]))), Sd = [U[1] * D[2] - U[2] * D[1], U[2] * D[0] - U[0] * D[2], U[0] * D[1] - U[1] * D[0]]; // (which of the car's eight sides leads: that one comes up a little; Sd: to the left of the way)
    const nose = add(mul(D, Math.cos(q8)), mul(Sd, -Math.sin(q8)));
    this.dbg = 'wave'; const r = global.RLU.reorient(c, global.RLU.lookAt(nose, U), this.wro || (this.wro = {}), 1 / 120); out.pitch = r.pitch; out.yaw = r.yaw; out.roll = r.roll; out.throttle = 1;
    const tilt = -dot(c.u, dir); // (how far the leading side is up)
    if (c.p[2] + c.v[2] * 0.017 < 17 + P.waveH && tilt > 0.1 && tilt < 0.6 && c.u[2] > 0.75) { const f = norm(flat(c.f)); this.seq = { kind: 'wave', t: 0, fx: dot(dir, f), rx: dot(dir, [-f[1], f[0], 0]) }; this.waves = (this.waves || 0) + 1; if (!cr) this.did('wavedash'); else this.did(Math.abs(cr) === 2 ? 'sidedash' : Math.abs(cr) === 4 ? 'backdash' : 'diagdash'); this.runSeq(c, 1 / 120, out); }
    return true;
  };
  Bot.prototype.decide = function (S, pred, c, role, out) {
    if (role === 'kickoff') return this.kickoff(S, c, out, 1 / 120);
    this.kick = null; this.kickSF = false;
    // the second man on a kickoff: cheat up behind the taker, ready for the ball off the 50/50
    if (P.kickCheat && S.kickoffPhase && role === 'support') {
      const spot = [clamp(c.p[0] * 0.3, -500, 500), -this.sign * P.kickCheatDist, 0], ds = len(flat(sub(spot, c.p)));
      if (ds > 200) { this.driveTo(c, spot, clamp(ds * 1.5, 400, MAXV), out, ds < 900); return out; }
      const toB = flat(sub(S.ball.p, c.p)), ang = Math.atan2(dot(toB, c.r), dot(toB, c.f)); out.steer = clamp(ang * 2.5, -1, 1); out.throttle = Math.abs(ang) > 0.3 ? 0.4 : 0;
      return out;
    }
    if (S.kickoffPhase && role !== 'save' && role !== 'attack') { // the others on a kickoff: collect the corner boost / a pad, then rotate
      const pad = this.padOnWay(c, S, [0, -this.sign * 2500, 0], 99); if (pad) { this.driveTo(c, pad.p, MAXV, out, true); return out; }
    }
    // a teammate is about to play it into space for him: he is on his way before the ball is
    const RT = this.runTo; if (P.passRun && RT && S.tick / 120 < RT.until && c.onGround && (role === 'support' || (role === 'back' && (!P.passHome || S.cars.length < 5)))) {
      const e = flat(sub(RT.tg, c.p)), d = len(e), g = this.sign, from = sub(RT.tg, [0, g * 500, 0]); this.dbg = 'pass-run';
      this.driveTo(c, d > 900 ? from : [0, g * GOAL_Y, 0], clamp((d - 150) / Math.max(0.25, RT.tb), 900, MAXV), out, false); return out;
    }
    if (P.demoHunt && (role === 'support' || role === 'back') && this.demoHunt(S, c, role, out)) return out;
    if (role === 'attack') return this.attack(S, pred, c, out);
    // a shot coming in: the keeper - and anyone else who can get a body on it
    // already on (or right by) the spot where it crosses the line: he stays on it, whatever else might be possible
    if (P.guard && P.gdFirst > 0 && !this.seq && c.onGround && this.savePath && (role === 'guard' || role === 'save')) { const L = this.lineSpot(c, this.savePath); if (L && L.left > -0.1 && (L.d < P.gdFirst || (role === 'guard' && P.gdHold)) && this.guard(S, this.savePath, c, out)) return out; }
    if (P.saveMove && !this.seq && (role === 'save' || role === 'guard' || P.saveMove > 1) && c.onGround) {
      const inn = pred.find((q) => -this.sign * q.p[1] > 5130 && Math.abs(q.p[0]) < 890 && q.p[2] < 640);
      // time enough: drive onto the ball itself, and send it out and to the side
      if (P.svClose && role === 'save' && inn && inn.t > 0.35 && c.u[2] > 0.95 && len(sub(S.ball.p, c.p)) < P.svCloseD) {
        const o = norm([Math.sign(S.ball.p[0] || 1) * 0.6, this.sign, 0]); if (this.closeIn(S, pred, c, o, out, true)) { if (this.seq) this.runSeq(c, 1 / 120, out); return out; }
      }
      if (inn && inn.t < P.svFrom && (role === 'save' || role === 'guard' || len(sub(S.ball.p, c.p)) < 2000) && this.saveMove(S, pred, c, out)) { if (this.seq) this.runSeq(c, 1 / 120, out); return out; }
    }
    if (role === 'guard' && this.savePath && this.guard(S, this.savePath, c, out)) return out;
    if (role === 'save') return P.keeperV2 ? this.save2(S, pred, c, out) : this.save(S, this.savePath || pred, c, out);
    this.kplan = null;
    return this.position(S, pred, c, role, out);
  };

  /**
   * A save: cut the ball's path at the earliest point in front of the goal this car can get to in time, and hit it
   * away (a jump / dodge into it when it is up); if nothing is reachable, cover where it will cross the line and
   * side-dodge into its path at the last moment.
   */
  Bot.prototype.save = function (S, path, c, out) {
    const ownY = -this.sign * GOAL_Y, ballNow = S.ball.p;
    let best = null;
    for (const q of path) {
      if (this.sign * (q.p[1] - ownY) < 60) break; // in the goal
      if (q.p[2] > 650) continue;
      const d = Math.max(0, len(flat(sub(q.p, c.p))) - 130);
      const sp = Math.max(0, dot(c.v, c.f)), ang = Math.abs(Math.atan2(dot(sub(q.p, c.p), c.r), dot(sub(q.p, c.p), c.f)));
      const acc = c.boost > 5 ? 1600 : 900, tt = Math.max(0, q.t - ang * 0.3 - 0.05);
      const tAcc = Math.max(0, (MAXV - sp) / acc), cover = tt < tAcc ? sp * tt + 0.5 * acc * tt * tt : sp * tAcc + 0.5 * acc * tAcc * tAcc + MAXV * (tt - tAcc);
      if (cover >= d) { best = q; break; }
    }
    const dn = len(sub(ballNow, c.p));
    if (c.onGround && P.saveReflex) {
      // a jump that meets it now (the simulated jump against its path - the high ones)
      const j = this.jumpMeet(c, path, P.saveJumpMinZ);
      if (j) { this.startSeq('jumpshot', { dodgeAt: 0, dbl: j.dbl }); return out; }
      // the dive: a dodge carries the car ~500 uu/s (plus what it's already doing) from 0.1 s, the body reaching ~140 past
      // its centre. Go at the last moment it still gets there - earlier than that, driving closer only helps
      let dv = null;
      for (const q of path) {
        if (this.sign * (q.p[1] - ownY) < 0) break;
        if (q.t > P.diveMaxT) break;
        if (q.t < 0.12 || q.p[2] > P.diveMaxZ) continue;
        const rel = flat(sub(q.p, add(c.p, mul(flat(c.v), q.t)))), dd = len(rel), margin = P.diveSpeed * (q.t - 0.1 - P.skSaveT * (1 - this.sk.k.sav)) + P.diveReach - dd;
        if (!dv || margin > dv.margin) dv = { q, rel, dd, margin };
      }
      if (dv && dv.margin >= -20 && dv.margin < P.diveLate) {
        const fx = dot(dv.rel, c.f) / (dv.dd || 1), rx = dot(dv.rel, c.r) / (dv.dd || 1);
        this.startSeq('dodge', { fx, rx }); return out;
      }
    }
    // a high ball on its way in: fly to it
    if (c.onGround && c.boost > 10 && (!best || best.p[2] > 420)) {
      const a = this.planAerial(c, path, S);
      if (a) { this.aer = a; return this.aerial(S, path, c, out, 1 / 120); }
    }
    if (best) {
      // meet it: aim a touch to the side of the ball's centre so it goes out wide, not back across our goal
      const side = Math.sign(best.p[0] || 1), aimP = [best.p[0] - side * 40, best.p[1] - this.sign * 60, 0];
      const h = best.p[2], hd = len(flat(sub(best.p, c.p)));
      if (h > 170) {
        // up in the air: get under its path, facing it, and jump so the car meets it at that height
        const dbl = h > 260, tj = dbl ? 0.32 + (h - 260) / 700 : 0.18 + (h - 120) / 600;
        if (hd > 260 || best.t > tj + 0.05) { this.driveTo(c, aimP, hd > 600 ? MAXV : Math.min(MAXV, hd / Math.max(0.1, best.t - tj) + 300), out, hd < 600); return out; }
        if (c.onGround) { this.startSeq('jumpshot', { dodgeAt: dbl ? 0 : Math.max(0.2, best.t - 0.06), dbl }); return out; }
      }
      this.driveTo(c, aimP, MAXV, out, false);
      if (c.onGround && dn < 420 && ballNow[2] < 220 && dot(norm(flat(sub(ballNow, c.p))), flat(c.f)) > 0.6 && this.contactT(c, this.S) < P.flipTmax) { const sideR = dot(norm(sub(ballNow, c.p)), c.r); this.startSeq('dodge', { fx: 1, rx: clamp(sideR * 2.5, -1, 1) }); }
      return out;
    }
    // too late to cut it off: be on the line where it crosses, then throw the car across its path
    const entry = path[path.length - 1].p, spot = [clamp(entry[0], -800, 800), ownY + this.sign * 160, 0];
    const tIn = path[path.length - 1].t, lat = dot(sub(entry, c.p), c.r);
    // the dive: dodge toward the point where the ball passes closest, timed so the car gets there with it
    let cl = null, cd = 1e9;
    for (const q of path) { if (q.t < 0.1 || q.p[2] > 300) continue; const dd = len(flat(sub(q.p, c.p))); if (dd < cd) { cd = dd; cl = q; } }
    if (c.onGround && cl && cd < 650 && cl.t <= 0.2 + Math.max(0, cd - 110) / 560) {
      const dir = sub(cl.p, c.p), fx = dot(dir, c.f) / cd, rx = dot(dir, c.r) / cd;
      this.startSeq('dodge', Math.abs(rx) < 0.25 ? { fx: Math.sign(fx) || 1, rx: 0 } : { fx, rx: Math.sign(rx) }); return out;
    }
    if (c.onGround && tIn < 0.5 && Math.abs(lat) < 650) { this.startSeq('dodge', Math.abs(lat) > 90 ? { fx: 0.15, rx: Math.sign(lat) } : { fx: 1, rx: 0 }); return out; }
    this.driveTo(c, spot, MAXV, out, false);
    if (len(flat(sub(spot, c.p))) < 250) { const toB = sub(ballNow, c.p); out.steer = clamp(Math.atan2(dot(toB, c.r), dot(toB, c.f)) * 3, -1, 1); out.throttle = 0.3; }
    return out;
  };
  /** How long the car needs to get its body to point x on the ground: turn, then accelerate (boost while it lasts), or
   *  back up to a point close behind it. Used by the keeper. */
  Bot.prototype.timeTo = function (c, x) {
    const to = flat(sub(x, c.p)), d = Math.max(0, len(to) - P.kReachR), fs = dot(c.v, c.f);
    const ang = Math.abs(Math.atan2(dot(to, c.r), dot(to, c.f)));
    const tTurn = ang * (0.22 + Math.max(0, fs) / 3600);
    const v0 = Math.max(0, fs * Math.cos(ang)), acc = c.boost > 8 ? 1550 : 850;
    const tAcc = Math.max(0, (MAXV - v0) / acc), dAcc = v0 * tAcc + 0.5 * acc * tAcc * tAcc;
    const tRun = d <= dAcc ? (-v0 + Math.sqrt(v0 * v0 + 2 * acc * d)) / acc : tAcc + (d - dAcc) / MAXV;
    let t = tTurn + tRun + this.sk.react * 0.5;
    if (ang > 2.2 && d < 700) t = Math.min(t, Math.sqrt(2 * d / 1300) + 0.1 + this.sk.react * 0.5); // reversing
    return t;
  };

  /**
   * The keeper (role 'save': a ball on its way into our goal). Pick where to meet it - the latest point on its path,
   * in front of the goal, that the car reaches with time to spare (later = more time to get set, nearer the goal =
   * the shot can't be angled past) - and keep that choice unless the path really changes. Get there early, stop on
   * the ball's line facing it, then take it: a block / flip into it, a jump, or a dive (the reactions below). A ball
   * nobody can meet from the ground is flown to.
   */
  /** Where a ball on its way in crosses just in front of the goal line, and whether this car can be there before it. */
  Bot.prototype.lineSpot = function (c, path) {
    const g = this.sign, q = path.find((x) => GOAL_Y + g * x.p[1] < P.gdDepth + 60); if (!q || Math.abs(q.p[0]) > 1000) return null;
    const spot = [clamp(q.p[0], -790, 790), -g * (GOAL_Y - P.gdDepth), 17], d = len(flat(sub(spot, c.p))), a = Math.abs(Math.atan2(dot(flat(sub(spot, c.p)), c.r), dot(flat(sub(spot, c.p)), c.f)));
    // near it, backing up is as good as turning round
    const need = d < 60 ? 0 : a > 2 && d < P.gdBackD ? 0.25 + d / 900 + Math.max(0, dot(c.v, c.f)) / 3000 : this.timeTo(c, spot) + P.gdSlack; return { q, spot, d, need, left: q.t - need - (q.p[2] > 300 ? 0.15 : 0) };
  };
  /** On the line: get to where it crosses, stop there facing the ball, and jump in time for a high one. */
  Bot.prototype.guard = function (S, path, c, out) {
    const L = c.onGround && c.u[2] > 0.9 ? this.lineSpot(c, path) : null; if (!L) return false; if (L.left < (this.gdOn && S.tick - this.gdOn < 10 ? -0.15 : 0)) return false; this.gdOn = S.tick;
    const t = L.q.t, z = L.q.p[2], e = flat(sub(L.spot, c.p)), fe = dot(e, c.f), re = dot(e, c.r), fs = dot(c.v, c.f), toB = flat(sub(S.ball.p, c.p)), ab = Math.atan2(dot(toB, c.r), dot(toB, c.f)); this.dbg = 'guard'; out.jump = false; out.boost = false; out.handbrake = false;
    const slip = len(sub(flat(L.spot), add(flat(c.p), mul(flat(c.v), t)))); // (where he would end up jumping now)
    if (z > P.gdJumpZ && Math.min(L.d + Math.abs(fs) * 0.3, slip) < 190) { // up to it: single or double jump, started so the car is at its height as it comes
      const want = z - 45, dbl = want > 215; let tr = null; for (let k = 0.05; k < 1.1; k += 0.02) if (jumpZ(k, dbl) >= want) { tr = k; break; } if (tr == null) tr = dbl ? 0.95 : 0.7;
      if (t <= tr + 0.03) { this.seq = { kind: 'jumpshot', t: 0, dodgeAt: 0, dbl, coast: true }; return this.runSeq(c, 1 / 120, out); }
    }
    if (L.d < 70 && Math.abs(fs) < 350) { // there: hold it, nose to the ball
      const k = clamp(fe * 6, -300, 300); out.throttle = clamp((k - fs) / 250, -1, 1); out.steer = Math.abs(ab) < 2 ? clamp(ab * 2, -1, 1) * (fs >= 0 ? 1 : -1) : 0; return true;
    }
    const ang = Math.atan2(re, fe), brake = Math.sqrt(2 * P.gdBrake * Math.max(0, L.d - 25)), back = Math.abs(ang) > 1.9 && L.d < P.gdBackD;
    if (back) { const v = Math.min(brake, 1300), a2 = Math.atan2(re, -fe); out.throttle = -fs < v - 40 ? -1 : -fs > v + 120 ? 1 : 0; out.steer = clamp(-a2 * 2.5, -1, 1); return true; }
    this.driveTo(c, L.spot, Math.min(MAXV, brake, L.d / Math.max(0.12, t - 0.25) * 1.5 + 500), out, false); if (fs > brake + 80) { out.throttle = -1; out.boost = false; } this.dbg = 'guard-go'; return true;
  };
  Bot.prototype.save2 = function (S, pred, c, out) {
    const ownY = -this.sign * GOAL_Y, ballNow = S.ball.p, now = S.tick / 120;
    // the path up to the goal line, with times as of now
    const path = [];
    for (const q of pred) { path.push(q); if (this.sign * (q.p[1] - ownY) < BR * 0.5) break; }
    if (!path.length) return this.position(S, pred, c, 'back', out);
    if (P.guard & 1 && this.guard(S, path, c, out)) return out;
    // reactions first: a jump that meets it now, or a dive at the last moment
    if (c.onGround) {
      const j = this.jumpMeet(c, path, P.saveJumpMinZ, P.kJumpFwd) || (P.kJumpAny ? this.jumpBlock(c, path) : null);
      if (j) { this.startSeq('jumpshot', { dodgeAt: 0, dbl: j.dbl, coast: true }); return out; }
      let dv = null;
      for (const q of path) {
        if (q.t > P.diveMaxT) break;
        if (q.t < 0.12 || q.p[2] > P.diveMaxZ) continue;
        const rel = flat(sub(q.p, add(c.p, mul(flat(c.v), q.t)))), dd = len(rel), margin = P.diveSpeed * (q.t - 0.1 - P.skSaveT * (1 - this.sk.k.sav)) + P.diveReach - dd;
        if (!dv || margin > dv.margin) dv = { q, rel, dd, margin };
      }
      // (only when not already standing on its line: a ball coming straight at a set keeper is blocked, not dived at)
      const onLine = dv && dv.dd < P.kBlockR;
      if (dv && !onLine && dv.margin >= -20 && dv.margin < P.diveLate) { this.startSeq('dodge', { fx: dot(dv.rel, c.f) / (dv.dd || 1), rx: dot(dv.rel, c.r) / (dv.dd || 1) }); return out; }
    }
    // a high one (a lob, a chip from distance): stand where it crosses just in front of the line, still, then jump into
    // its way; too far to get there in time: fly to it
    if (P.kHigh && c.onGround) { const h = this.highSave(S, path, c, out); if (h) return h; }
    // where to meet it (re-chosen when the path moves away from the chosen point, or it becomes unreachable)
    let K = this.kplan;
    const stale = !K || now - K.at > 1.5 || !path.some((q) => len(sub(q.p, K.q.p)) < P.kReplan && Math.abs(q.t - (K.tq - now)) < 0.35);
    if (stale) {
      K = null;
      let bestNeed = 1e9;
      for (let i = path.length - 1; i >= 0; i--) {
        const q = path[i];
        if (this.sign * (q.p[1] - ownY) < P.kMinDepth || q.p[2] > P.kMaxZ) continue;
        const need = this.timeTo(c, q.p) + (q.p[2] > 170 ? P.kJumpT : 0) + P.kMargin;
        if (need > q.t) continue;
        // the latest point that works, or (kPickFast) the one the car gets set at soonest
        if (!P.kPickFast) { K = { q, tq: now + q.t, at: now }; break; }
        if (need < bestNeed - 0.05) { bestNeed = need; K = { q, tq: now + q.t, at: now }; }
      }
      this.kplan = K;
    }
    // nothing on the ground in time: fly to it, or else race for its line at the goal (and dive / jump from there)
    if (!K) { this.dbg = 'k-old'; return this.save(S, this.savePath || path, c, out); } // no time to get set: cut it off as best we can
    // the meeting point on its path; the car stands on the ball's line a touch goal-side of it, nose toward the ball
    const q = K.q, vin = norm(flat(q.v)), tLeft = K.tq - now;
    const high = q.p[2] > 200, stand = sub(flat(q.p), mul(vin, high ? 0 : P.kStandBack));
    const ds = len(flat(sub(stand, c.p))), setR = high ? P.kSetRHigh : P.kSetR;
    if (ds > setR) {
      // on the way: arrive with time in hand, not flat out past it
      const v = clamp(ds / Math.max(0.15, tLeft - P.kMargin * 0.5) + 250, 500, MAXV);
      const toS = flat(sub(stand, c.p)), angS = Math.atan2(dot(toS, c.r), dot(toS, c.f)), fs0 = dot(c.v, c.f);
      if (Math.abs(angS) > 2.0 && ds < P.kReverseDist && fs0 < 500) {
        // it's behind us and close: back onto it (reversing, the steering works the other way round)
        const angB = Math.atan2(dot(toS, c.r), -dot(toS, c.f));
        out.throttle = -1; out.steer = clamp(-angB * 2.5, -1, 1); this.dbg = 'k-back';
        if (-fs0 > ds * 2.2) out.throttle = 0.3; // ease off as it gets there
        return out;
      }
      this.dbg = 'k-go'; this.driveTo(c, stand, ds > 1200 ? MAXV : v, out, false); return out;
    }
    // set: face the ball, hold the spot
    const toB = flat(sub(ballNow, c.p)), ang = Math.atan2(dot(toB, c.r), dot(toB, c.f)), fs = dot(c.v, c.f);
    this.dbg = 'k-set';
    out.steer = clamp(ang * 2.5, -1, 1);
    if (Math.abs(ang) > 1.6) { out.throttle = fs > 300 ? -1 : 1; out.handbrake = fs > 400; }
    else {
      // hold the spot: creep forward / back along the car's own line onto it
      const fe = dot(flat(sub(stand, c.p)), flat(c.f)), want = clamp(fe * 3, -500, 500);
      out.throttle = clamp((want - fs) / 300, -1, 1);
      if (high && tLeft > 0.4) out.steer = clamp(ang * 1.5, -0.6, 0.6);
    }
    // the ball arriving in front: go to meet it - a flip into it at the last moment clears it
    const bd = len(sub(ballNow, c.p)), front = dot(norm(toB), flat(c.f));
    if (c.onGround && front > 0.85 && ballNow[2] < 200 && bd < P.dodgeDist + 60 && this.contactT(c, this.S) < P.flipTmax) { this.startSeq('dodge', { fx: 1, rx: clamp(dot(norm(toB), c.r) * 2, -1, 1) }); return out; }
    if (front > 0.85 && tLeft < 0.6) { out.throttle = 1; }
    return out;
  };
  /**
   * Playing a ball on a side wall: the earliest point on its path along the wall (or just off it) the car can reach in
   * time, approached as if the wall were unrolled onto the floor (that sends the car up the ramp at the right place and
   * angle), arriving on time but never too slow to climb; on the wall, straight at the ball and a flip into it at the end.
   */
  /** The wall nearest a point: side walls, back walls (not the goal mouth) and the corner cuts. {n: outward normal
   *  (flat), d: horizontal distance to it, kind}, or null in the goal mouth. */
  const nearestWall = (p) => {
    const ax = Math.abs(p[0]), ay = Math.abs(p[1]), sx = Math.sign(p[0]) || 1, sy = Math.sign(p[1]) || 1;
    const side = { n: [sx, 0, 0], d: 4096 - ax, kind: 'side' }, back = { n: [0, sy, 0], d: 5120 - ay, kind: 'back' };
    const corner = { n: [sx * Math.SQRT1_2, sy * Math.SQRT1_2, 0], d: (8064 - ax - ay) * Math.SQRT1_2, kind: 'corner' };
    let w = side; if (back.d < w.d) w = back; if (corner.d < w.d) w = corner;
    if (w.kind === 'back' && ax < 1050 && p[2] < 760) return null; // the goal mouth
    return w;
  };
  /**
   * Playing a ball on a wall (side, back or corner): the earliest point on its path along the wall the car can reach in
   * time; from the floor first to the foot of that wall a way back from the ball along it (so the car runs onto the wall
   * along it and climbs gradually into the ball), then at the wall unrolled onto the floor; on the wall straight at the
   * ball (no flip: a flip on a wall starts with a jump off it). Arrives on time but never too slow to climb.
   */
  Bot.prototype.wallPlay = function (S, pred, c, out) {
    const onWall = c.onGround && c.u[2] < 0.7;
    let K = null, W = null;
    for (const q of pred) {
      if (q.t > 2.4) break;
      if (q.p[2] < 160 || q.p[2] > 1700) continue;
      const w = nearestWall(q.p);
      if (!w || w.d > P.wallBallD || (!P.wallAll && w.kind !== 'side')) continue;
      // the car must be near that wall already (and on its side of the field)
      const cd = dot(w.n, sub(flat(q.p), flat(c.p))) + w.d; // the car's distance from that wall, along its normal
      if (cd > P.wallCarD || dot(flat(c.p), w.n) < 0) continue;
      if (w.kind === 'side' && this.sign * (q.p[1] - c.p[1]) < -300) continue; // behind us up the field: don't chase it back
      const climb = Math.max(0, q.p[2] - 150), base = add(flat(q.p), mul(w.n, w.d - 200));
      const need = (onWall ? len(sub(q.p, c.p)) / Math.max(900, len(c.v)) : this.timeTo(c, base) + climb / 1400) + 0.15;
      if (need <= q.t) { K = q; W = w; break; }
    }
    if (!K) return false;
    // room around a ball on the side wall in their half: up it on the wheels for a ceiling shot, no jump off at it
    if (P.ceil && P.wallUp && W.kind === 'side' && !this.wall && c.onGround && c.boost > P.ceilBoost + 5 && this.canCeil(S, c, K)) { this.wall = { t0: S.tick / 120, sx: Math.sign(K.p[0]), on: 0, take: 1 }; this.walls = (this.walls || 0) + 1; this.wallTakes = (this.wallTakes || 0) + 1; if (this.upWall(S, pred, c, out)) return true; }
    // it can be met on the floor before it gets up the wall: play it there instead
    if (W.kind !== 'side' || P.wallPreferAll) { const rg = this.reach(c, pred, 150); if (rg && rg.t < K.t - P.wallPreferT) return false; }
    const n = W.n, qh = flat(K.p), toB = sub(ballP(S), c.p), dn = len(toB);
    let t = [-n[1], n[0], 0]; if (dot(t, sub(qh, flat(c.p))) < 0) t = mul(t, -1); // along the wall, the way the car is going
    const carD = dot(n, sub(qh, flat(c.p))) + W.d; // car's distance from the wall
    const unrolled = add(add(qh, mul(n, W.d - 256)), mul(n, Math.max(0, K.p[2] - 120)));
    let target;
    if (onWall) target = sub(K.p, mul(t, 60));
    else if (carD > P.wallEntryD) {
      const back = P.wallEntryBack + Math.max(0, K.p[2] - 150) * P.wallEntryK;
      target = sub(add(qh, mul(n, W.d - P.wallEntryD)), mul(t, back));
      if (dot(sub(flat(c.p), target), t) > 0) target = unrolled; // already past the entry point
    } else target = unrolled;
    const dist = onWall ? len(sub(target, c.p)) : len(flat(sub(target, c.p)));
    const speed = clamp(dist / Math.max(0.1, K.t - 0.1) + 200, P.wallMinSpeed, MAXV);
    this.dbg = (onWall ? 'wall-on-' : 'wall-go-') + W.kind;
    this.driveTo(c, target, speed, out, false);
    if (onWall && c.onGround && dn < P.wallDodge && dot(norm(toB), c.f) > 0.5) {
      const l = norm(toB); this.startSeq('dodge', { fx: clamp(dot(l, c.f) * 1.5, -1, 1), rx: clamp(dot(l, c.r) * 1.5, -1, 1) });
    }
    return true;
  };
  const ballP = (S) => S.ball.p;
  /** The ball at time t from now, between the steps of its path. */
  const ballAt = (S, pred, t) => {
    let a = { p: S.ball.p, v: S.ball.v, t: 0 };
    if (t <= 0) return a;
    for (const q of pred) { if (q.t >= t) { const k = (t - a.t) / Math.max(1e-4, q.t - a.t); return { p: add(a.p, mul(sub(q.p, a.p), k)), v: add(a.v, mul(sub(q.v, a.v), k)), t }; } a = q; }
    return a;
  };
  /**
   * Carrying the ball in the air (an air dribble): hold a spot just below and behind the ball, matching its velocity, so
   * the nose keeps nudging it on toward their goal. A PD on position / velocity gives the acceleration wanted; the car
   * points its nose along it and boosts as much as that needs (boost is the only push in the air).
   */
  /**
   * Air roll: the way up for a car flying along dir, turning round the nose while K lasts - some of the time, for the players
   * who can. Off well before a strike (left: seconds to it), so the hit itself is not a gamble.
   */
  Bot.prototype.rollUp = function (K, c, dir, up, left, dt) {
    if (K.spin == null) { const on = P.airRoll > 0 && Math.random() < P.airRoll * this.sk.k.aer; K.spin = on ? (Math.random() < 0.5 ? -1 : 1) * (Math.random() < P.tornado * clamp(this.sk.q.adr - 0.6, 0, 1) ? P.toRate : P.rollRate) : 0; K.phi = 0; }
    if (K.att === undefined) { const l = Math.random(), can = (K === this.carry ? P.crNew * clamp(this.sk.q.adr, 0.2, 1.7) * this.sk.k.adr : P.aerInv * this.sk.k.aer); K.att = l < can ? (K === this.carry ? pickOf(['invcarry', 'knifecarry', 'switchcarry', 'helicarry', 'snapcarry', 'slowcarry', 'pendcarry']) : pickOf(['invaerial', 'invaerial', 'knifeaerial', 'tornadoaerial', 'switchaerial'])) : null; if (P.forceAtt) K.att = P.forceAtt; if (K.att) K.spin = /^switch/.test(K.att) ? P.toRate : K.att === 'tornadoaerial' ? 7 : K.att === 'slowcarry' ? 2.1 : 0; }
    if (K.att && !c.onGround && left >= P.rollOff) { const u = norm(sub([0, 0, 1], mul(dir, dir[2]))), sd = [dir[1] * u[2] - dir[2] * u[1], dir[2] * u[0] - dir[0] * u[2], dir[0] * u[1] - dir[1] * u[0]]; K.at0 = (K.at0 || 0) + dt; let w = /^knife/.test(K.att) ? sd : /^inv/.test(K.att) ? mul(u, -1) : u;
      if (K.att === 'snapcarry') { const a = Math.floor(K.at0 / 0.32) * Math.PI / 2; w = add(mul(u, Math.cos(a)), mul(sd, Math.sin(a))); } else if (K.att === 'pendcarry') { const a = 1.25 * Math.sin(K.at0 * 6); w = add(mul(u, Math.cos(a)), mul(sd, Math.sin(a))); } else if (K.att === 'slowcarry' || K.att === 'tornadoaerial') { K.phi += K.spin * dt; w = add(mul(u, Math.cos(K.phi)), mul(sd, Math.sin(K.phi))); }
      if (/^switch/.test(K.att)) { K.phi += K.spin * dt; if (Math.abs(K.phi) > 3.3) { K.spin = -K.spin; K.phi = Math.sign(K.phi) * 3.3; } w = add(mul(u, Math.cos(K.phi)), mul(sd, Math.sin(K.phi))); }
      K.attT = (K.attT || 0) + (K.att === 'helicarry' ? 0 : dot(c.u, norm(w)) > (/^(tornado|switch|snap)/.test(K.att) ? 0.3 : 0.7) ? dt : 0); if (K.attT > (/aerial$/.test(K.att) ? 0.2 : 0.32) && !K.attD) { K.attD = 1; this.did(K.att); } if (K.attD) { this.attK = K.att; this.attAt = this.S.tick / 120; } return w; }
    if (!K.spin || left < P.rollOff || c.onGround) return up;
    if (dot(c.f, dir) > 0.75) { K.phi += K.spin * dt; this.rolled = (this.rollAt != null && this.S.tick / 120 - this.rollAt < 1 ? this.rolled || 0 : 0) + Math.abs(dot(c.w, c.f)) * dt; if (this.rolled > 8.5 && K === this.carry && !K.tor) { K.tor = true; this.did('tornado'); } if (this.rolled > 6.28 && !K.full) { K.full = true; this.spins = (this.spins || 0) + 1; } this.rollAt = this.S.tick / 120; }
    const u = norm(sub(up, mul(dir, dot(up, dir)))), sd = [dir[1] * u[2] - dir[2] * u[1], dir[2] * u[0] - dir[0] * u[2], dir[0] * u[1] - dir[1] * u[0]]; return add(mul(u, Math.cos(K.phi)), mul(sd, Math.sin(K.phi)));
  };
  /** A flip still to use in the air: a reset off the ball, or within 1.25 s of a single jump. */
  const pickOf = (l) => l[Math.floor(Math.random() * l.length)];
  const hasFlip = (c) => !c.onGround && !c.onBall && c.airTime > 0.03 && /* (in the first moments off the ball the wheels still count as down: a press would be a jump, not a flip) */ !c.hasFlipped && !c.hasDoubleJumped && (!c.hasJumped || c.airTime < 1.2);
  /** The flips there are, played through against the ball: does one put it in their goal? Then it is done. */
  Bot.prototype.flipShot = function (S, c, gD, out) {
    if (!hasFlip(c) || gD > P.fsFrom || (this.fsN = (this.fsN || 0) + 1) % 3) return false;
    const rel = sub(S.ball.p, c.p), d0 = len(rel); if (d0 > 330) return false; if (this.gotReset && d0 < P.fsGap && -dot(rel, c.u) > d0 * P.fsWh) return false; /* (wheels still on it: the flip would only land on the ball again) */ const tFall = this.ceil ? P.ceilFlipT : c.v[2] < -300 ? P.fallFlipT : 0.3; // (a flip stops the fall after 0.15 s: falling with the ball, it must land before that)
    const f = norm(flat(c.f)), rt = [-f[1], f[0], 0], vf = len(flat(c.v)), rev = dot(c.v, c.f) < 0; let best = null; // (rev: flying tail first - then it is the flip ahead that goes against the travel and pushes harder)
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8, fx = Math.cos(a), rx = Math.sin(a), k = flipPush(rev ? -fx : fx, rx, vf); let v = add(c.v, add(mul(f, rev ? -k[0] : k[0]), mul(rt, k[1]))); const sp0 = len(v); if (sp0 > MAXV) v = mul(v, MAXV / sp0);
      const w = sub(v, S.ball.v), cl = dot(rel, w); if (cl <= 0) continue; // when does the car's body reach the ball?
      const A = dot(w, w), D = cl * cl - A * (d0 * d0 - 130 * 130); if (D < 0) continue; const t = Math.max(0, (cl - Math.sqrt(D)) / A); if (t > tFall) continue;
      const dn = norm(sub(rel, mul(w, t))), sp = Math.sqrt(A), al = dot(w, dn) / sp; if (al < 0.45) continue;
      const bp = add(S.ball.p, add(mul(S.ball.v, t), [0, 0, -325 * t * t])); let on = onGoal(bp, hitOut(add(S.ball.v, [0, 0, -G * t]), dn, sp, al), this.sign) * Math.min(1, 0.4 + al * 0.7) - t * 0.5;
      if ((this.gotReset || this.ceil) && P.touch && on < 0.35) { const w = hitOut(add(S.ball.v, [0, 0, -G * t]), dn, sp, al), tg = norm(sub([clamp(bp[0] * 0.3, -500, 500), this.sign * GOAL_Y, 330], bp)), k = dot(norm(add(w, [0, 0, 120])), tg); const cone = this.ceil ? P.ceilCone : P.fsCone; if (k > cone) on = Math.max(on, 0.32 + (k - cone) * al - t * 0.2); } // (with a flip won back a few degrees off is near enough: touchHelp)
      if (!best || on > best.on) best = { on, fx, rx };
    }
    if (!best || best.on < (this.ceil ? P.ceilMin : P.fsMin)) return false;
    this.carry = null; this.aer = null; this.flipped = (this.flipped || 0) + 1; if (this.gotReset) { this.resetShots = (this.resetShots || 0) + 1; this.resetFlipT = S.tick / 120; this.resetN = this.airResets || 1; this.resetBack = best.fx < -0.6; this.resetSide = Math.abs(best.rx) > 0.8; if (this.resetSide) this.will('sidereset', 0.4); if (this.resetSty === 'arsenalreset') { this.purpT = S.tick / 120; this.will('purple', 0.4); } } else if (Math.abs(best.rx) > 0.8 || best.fx < -0.6) { this.airFl = best.fx < -0.6 ? 'airmusty' : 'airside'; this.airFlT = S.tick / 120; this.will(this.airFl, 0.4); }
    this.seq = { kind: 'airflip', t: 0, fx: best.fx, rx: best.rx }; this.dbg = 'flip-shot'; this.runSeq(c, 1 / 120, out); return true;
  };
  /** Going for a flip reset: under way together with the ball and closing on it gently, the car turns its wheels to it. */
  Bot.prototype.goReset = function (S, c, K, gD, toGoal, out, dt) {
    const rel = sub(S.ball.p, c.p), w = sub(S.ball.v, c.v), now = S.tick / 120;
    if (c.onBall) { K.rs = null; return false; } if (this.gotReset && !K.rs && c.airTime <= 0.03) return false;
    const d = len(rel);
    if (!K.rs) {
      if (K.plan == null) K.plan = P.forceShow || Math.random() < P.shPlan * clamp(this.sk.k.flk * 1.25, 0.3, 1) ? 'show' : 'reset'; if (K.plan === 'show' && K.shF !== 1 && !this.gotReset && gD > 1300 && K.t < 2.6) return false; // (what he is up to this time: a shot with a turn in it, or the reset)
      if (K.plan === 'reset' && !K.rs && !this.gotReset && K.t > P.shSwap) K.plan = 'show'; /* (no reset in it this time: a turn instead) */ if (K.rsOk == null) K.rsOk = Math.random() < odds(0.97, this.sk.q.rst); if (!K.rsOk) return false; const lk = clamp(this.sk.q.rst, 1, 1.8); // (lk: a freestyler takes it on where others would not) // (some always look for the reset, some never)
      const zEnd = S.ball.p[2] + S.ball.v[2] - 325; // (it takes about a second)
            if (K.chain || K.cab ? d > 330 || rel[2] < -20 || c.p[2] < 330 || c.boost < 3 || S.cars.some((q) => q.team !== c.team && !q.demoed && len(sub(q.p, S.ball.p)) < 230) :hasFlip(c) && this.gotReset && !K.chain && !K.cab || (K.rsN || 0) >= P.rsTries * lk || K.t < 0.15 || gD < P.rsMinD / lk || gD > P.rsMaxD || zEnd < P.rsMinZ - 120 * (lk - 1) || c.p[2] < P.rsMinZ - 180 - 80 * (lk - 1) || d > 360 * Math.sqrt(lk) || len(w) > P.rsRel * lk || rel[2] < 0 || c.boost < 5 || dot(S.ball.v, toGoal) < P.rsPace / lk || Math.hypot(S.ball.v[0], S.ball.v[1], Math.min(0, S.ball.v[2] - 500)) > P.rsKeep) return false; // (too fast: the car could not keep up)
      if (S.cars.some((q) => q.team !== c.team && !q.demoed && len(sub(q.p, S.ball.p)) < P.rsOpp / lk)) return false;
      K.rs = { n: norm(add(mul(norm(rel), 0.6), mul(norm(add(mul(toGoal, 0.8), [0, 0, 0.6])), 0.4))), at: now }; if (K.chain && hasFlip(c)) { const fg = dot(norm(flat(c.f)), toGoal); if (P.dbgCh) P.dbgCh.push(+fg.toFixed(2)); K.rs.sty = P.forceCh || pickOf(gD < 4300 && Math.random() < 0.45 ? ['jakze', 'jakze', 'rapid', 'tko'] : ['stallreset', 'maktuf', 'maktuf', 'murie', 'murie', 'shay']); K.chd = 1; K.rs.heli = 0; K.chain = false; } else if (K.cab) { K.rs.sty = 'cabbage'; K.rs.heli = 0; K.cab = false; } else if (K.rs.sty === undefined && !P.forceRs && Math.random() < P.evK * this.sk.k.rst) { K.rs.sty = 'evample'; K.rs.heli = 0; } if (K.wantRs && !K.chd) { if (K.wantRs !== 'plain') { K.rs.sty = K.wantRs; K.rs.heli = 0; } else { K.rs.sty = null; } } if (P.forceRs && !K.chd) { K.rs.sty = P.forceRs; K.rs.heli = 0; } if (K.rs.sty === undefined && Math.random() < 0.13 * this.sk.k.rst) { K.rs.sty = 'arsenalreset'; K.rs.heli = 0; } if (K.rs.sty === 'arsenalreset') K.rs.n = norm(add(mul(norm(rel), 0.45), mul(norm(add(toGoal, [0, 0, 0.12])), 0.55))); K.rsN = (K.rsN || 0) + 1; this.rsTried = (this.rsTried || 0) + 1;
    }
    const Q = K.rs, over = Q.sty === 'evample'; if (over) { const h = add([0, 0, -1], mul(toGoal, 0.22)); Q.n = norm(h); } let n = Q.n; if (now - Q.at > P.rsTime * (over ? 1.15 : CH[Q.sty] && Q.sty !== 'stallreset' ? 1.35 : 1) || d > (over ? 620 : 480)) { K.rs = null; return false; }
    if (Q.st && (Q.sty === 'jakze' || Q.sty === 'rapid' || Q.sty === 'tko') && now - Q.st < 0.7 && c.hitTick >= 0 && S.tick - c.hitTick < 4) { this.did(Q.sty); this.resetFlipT = now; this.resetSty = Q.sty; this.resetN = 1; this.resetSide = this.resetBack = this.resetHeli = false; this.chT = null; K.rs = null; return false; } // (these finish: the front flip takes him through the ball)
    // on its own power: before he turns over he gives himself, with the boost, just the speed that brings him to the ball while he turns; from then on
    // car and ball fall together and only that little drift counts. The wheels go to where the ball will be
    if (Q.heli == null) Q.heli = Math.random() < P.heli * this.sk.k.rst * clamp(this.sk.q.rst, 0.3, 1.6) ? (Math.random() < 0.5 ? -1 : 1) : 0;
    if (Q.sty === undefined) { const l = Math.random(), can = P.rsNew * clamp(this.sk.k.rst * 1.2, 0.15, 1); Q.sty = Q.heli || l > can ? null : pickOf(['arsenalreset', 'overreset', 'barrelreset', 'twistreset', 'stallreset']); if (Q.sty === 'stallreset' && !hasFlip(c)) Q.sty = 'twistreset'; }
    if (P.rsReal && !over && !CH[Q.sty] && Q.sty !== 'cabbage') {
      if (!Q.go) {
        const nr = norm(rel), away = dot(w, nr); if (Q.p0 == null) { Q.p0 = now; Q.ph = away > P.rsAway ? 1 : 0; Q.k0 = c.hitTick; Q.pops = 0; }
        const fly = (dir, on, al0) => { const bl = sub(mul(dir, dot(nr, dir)), nr), up = Q.ph && len(bl) > 0.12 ? norm(bl) : c.u, /* (rolled so that the wheels are on the ball's side already: the roll costs nothing while he boosts) */ o = global.RLU.reorient(c, global.RLU.lookAt(dir, up), K.pro || (K.pro = {}), dt); out.pitch = o.pitch; out.yaw = o.yaw; out.roll = o.roll; out.throttle = 1; out.boost = on && dot(c.f, dir) > al0; Q.dv = [0, 0, 0]; this.dbg = 'reset-go'; return true; };
        if (now - Q.p0 > P.rsPrep || c.boost < 2 || d > 420) { K.rs = null; return false; }
        if (Q.ph === 0) { // the pop: hard enough to send it a little ahead
          if (away > P.rsAway) Q.ph = 1; else return fly(norm(add(w, mul(nr, P.rsPop))), true, 0.88);
        }
        if (Q.ph === 1) { // after it, nose already on it, until there is room for the nose to swing past
          if (d + away * Math.abs(away) / 2100 > P.rsRoom) Q.ph = 2; else if (away < 25) { if (Q.pops++ > 1) { K.rs = null; return false; } Q.ph = 0; } return fly(nr, false, 1);
        }
        const turnA = Math.acos(clamp(-dot(c.u, nr), -1, 1)), T = clamp(Math.max(turnA / P.rsTurnV + 0.16 + (Q.heli ? 0.28 : /over|barrel/.test(Q.sty || '') ? 0.12 : 0), (d - P.rsPress) * P.rsSwing / Math.max(10, d - P.rsNose)), 0.4, 1.4), arrive = mul(norm(add(nr, mul(n, Q.sty === 'arsenalreset' ? 0.8 : 0.25))), P.rsPress), dv = sub(w, mul(sub(arrive, rel), 1 / T)), m = len(dv);
        const wh = -dot(c.u, nr); if (m > P.rsSlack && !(-away > (wh > 0.2 ? P.rsIn1 : P.rsIn1 + 60)) && !(d < 185 && -away > 80)) return fly(norm(dv), m > 9, 0.93);
        Q.go = now; Q.at = now;
      }
      const tl = clamp((d - P.rsPress) / Math.max(60, -dot(w, norm(rel))), 0, 0.5); Q.n = norm(sub(add(rel, mul(w, tl)), [0, 0, 0]));
    }
    // first the turn, out of the nose's reach of the ball; wheels to it, then in
    if (Q.go) n = Q.n; const al = -dot(c.u, n) * (Q.sty === 'cabbage' ? -1 : 1), along = dot(rel, n), lat = sub(rel, mul(n, along)), front = !P.frOff && (Q.sty === 'jakze' || Q.sty === 'rapid' || Q.sty === 'tko'), fgo = dot(norm(flat(c.f)), toGoal), close = CH[Q.sty] && Q.sty !== 'stallreset' && (!Q.st || (front && al < P.frAl)) ? clamp((along - P.frG) * 5, -600, 300) : al > P.rsTurned ? P.rsIn : clamp((along - P.rsGap) * 4, -400, 300);
    if (over && along < 120) { const back = add(sub(S.ball.p, mul(toGoal, 215)), [0, 0, along < 60 ? 190 : 230]), up = sub(back, c.p); Q.dv = sub(add(S.ball.v, mul(up, 4.5)), c.v); } else if (front && !Q.st) { const w = sub(sub(sub(S.ball.p, mul(toGoal, P.frB)), [0, 0, P.frD]), c.p); Q.dv = sub(add(S.ball.v, mul(w, 5)), c.v); Q.at0 = len(w); } else if (front && now - Q.st < P.frN) Q.dv = null; else Q.dv = Q.go ? (Q.last = d < P.rsLastD && -dot(c.u, norm(rel)) > 0.8) ? sub(add(add(S.ball.v, mul(sub(rel, add(mul(c.u, dot(rel, c.u)), mul(c.f, 9))), 5)), mul(n, P.rsPressV)), c.v) : [0, 0, 0] : sub(add(add(S.ball.v, mul(lat, 4)), mul(n, close)), c.v); // (what the air control help evens out; nothing for one who came in on his own power)
    const fw = norm(sub(c.u, mul(n, dot(c.u, n)))), flatF = norm(sub(c.f, mul(n, dot(c.f, n)))); let nose = al > 0.9 ? flatF : fw; // a quarter turn back, over the tail
    if (Q.heli == null) Q.heli = Math.random() < P.heli * this.sk.k.rst * clamp(this.sk.q.rst, 0.3, 1.6) ? (Math.random() < 0.5 ? -1 : 1) : 0;
    if (Q.sty === undefined) { const l = Math.random(), can = P.rsNew * clamp(this.sk.k.rst * 1.2, 0.15, 1); Q.sty = Q.heli || l > can ? null : pickOf(['arsenalreset', 'overreset', 'barrelreset', 'twistreset', 'stallreset']); if (Q.sty === 'stallreset' && !hasFlip(c)) Q.sty = 'twistreset'; }
    if (Q.sty === 'arsenalreset') { const w = [0, 0, 1], q = sub(w, mul(n, dot(w, n))); if (len(q) > 0.2) nose = norm(q); } // nose to the sky, wheels on the back of the ball
    else if (Q.sty === 'overreset' && al < 0.9) nose = mul(fw, -1); // the other way round: over the nose
    else if (Q.sty === 'barrelreset' && al < 0.9) nose = flatF; // round the long axis
    else if (Q.sty === 'twistreset' && al < 0.9) nose = norm(add(fw, add(mul(flatF, 0.9), mul([n[1] * fw[2] - n[2] * fw[1], n[2] * fw[0] - n[0] * fw[2], n[0] * fw[1] - n[1] * fw[0]], 0.8)))); // both at once
    if (CH[Q.sty] && !Q.st && (Q.sty === 'stallreset' ? al > 0.6 : front ? fgo > P.frF && len(c.w) < 3 && Q.at0 < P.frW : now - Q.at > 0.05) && hasFlip(c)) { Q.st = now; Q.sd = Math.random() < 0.5 ? -1 : 1; this.chT = { k: Q.sty, t: now }; }
    { const M = CH[Q.sty], e = Q.st ? now - Q.st : 9; if (M && (e < 0.05 || (M.x && e < 0.05 + M.c))) { const v = e < 0.05 ? M.f : M.x; out.jump = e < 0.05; out.pitch = v[0]; out.yaw = v[1] * (Q.sty === 'stallreset' ? 1 : Q.sd); out.roll = v[2] * (Q.sty === 'stallreset' ? 1 : Q.sd); out.throttle = 1; out.boost = false; this.dbg = 'reset'; return true; } } // roll against yaw: the flip goes nowhere, the car hangs
    if (Q.heli && al > 0.45) { const a = Q.heli * P.heliRate, sd = [n[1] * flatF[2] - n[2] * flatF[1], n[2] * flatF[0] - n[0] * flatF[2], n[0] * flatF[1] - n[1] * flatF[0]]; nose = add(mul(flatF, Math.cos(a)), mul(sd, Math.sin(a))); Q.turn = (Q.turn || 0) + Math.abs(dot(c.w, n)) * dt; } // a helicopter: round and round flat under the ball on the way in
    if (front && !Q.st) { const w = sub(toGoal, mul(n, dot(toGoal, n))); if (len(w) > 0.2) nose = norm(w); Q.n = [0, 0, 1]; } // (the nose round first: a front flip has to push the way the ball goes)
    if (Q.sty === 'cabbage') { if (dot(c.u, n) > 0.6 && c.hitTick >= 0 && S.tick - c.hitTick < 4 && now - Q.at > 0.12) { this.did('cabbage'); this.cabT = now; K.rs = null; return false; } nose = norm(sub(c.f, mul(n, dot(c.f, n)))); }
    const wn = Q.go ? norm(sub(n, mul(nose, P.rsAxle))) : n; /* (the axles are not in the middle of the car: the ball a little ahead of it, and all four wheels touch at once) */ const o = global.RLU.reorient(c, global.RLU.lookAt(Q.go ? norm(add(nose, mul(n, P.rsAxle))) : nose, mul(wn, Q.sty === 'cabbage' ? 1 : -1)), K.rro || (K.rro = {}), dt);
    out.pitch = o.pitch; out.yaw = o.yaw; out.roll = o.roll; out.throttle = 1; out.boost = false; this.dbg = 'reset'; return true;
  };
  Bot.prototype.airCarry = function (S, c, out, dt, pred) {
    const K = this.carry, ball = S.ball; K.t += dt; if (K.t > 0.7 && !K.nm && len(sub(ball.p, c.p)) < 260) { K.nm = 1; this.did('airdribble'); }
    // a reset under way is seen through
    if (P.flipReset && K.rs) { const tg = norm(flat(sub([0, this.sign * GOAL_Y, 0], ball.p))); if (this.goReset(S, c, K, len(flat(sub([0, this.sign * GOAL_Y, 0], ball.p))), tg, out, dt)) return out; }
    // the finish: carried into range of their goal (or about to run out of carry), strike it - an aerial shot at the
    // goal (airTarget aims at the net inside P.airShootDist), not a soft nudge that lets it drift in or away
    const gD = len(flat(sub([0, this.sign * GOAL_Y, 0], ball.p)));
    // ... or something to look at first: only high enough, close enough to the ball and with the time for it before the goal. The turn is as long as
    // there is time for (T: its share); without a flip in hand it ends in a boost into the ball instead
    { const fl = hasFlip(c), tok = this.gotReset || 1, late = !this.gotReset; if ((fl || late) && !K.rs && !c.onBall && K.t > (late ? P.shWait : 0) && K.shF !== tok && gD < P.shFar && gD > 1300 && len(sub(ball.p, c.p)) > 113 && c.boost > (late ? 14 : 0)) {
      const v = Math.max(500, this.sign * ball.v[1]), can = []; Object.keys(SHOW).forEach((k) => { if (!fl && (k === 'carousel' || k === 'hesi')) return; if (fl && gD > 6200) return; for (const T of k === 'hesi' ? [1] : k === 'carousel' ? [1] : [1, 0.8, 0.62, 0.5]) { const t = SHOW[k].T * T, z = ball.p[2] + ball.v[2] * t - 325 * t * t; if (gD - v * t > 500 && gD - v * t < P.shLeft && z > P.shLow && (this.gotReset || !fl || !c.hasJumped || c.airTime + t < 1.15)) { can.push([k, T]); if (SHOW[k].T > 1.1) can.push([k, T], [k, T]); break; } } });
      if (can.length || !late) K.shF = tok; /* (too early for one: he looks again) */ const f = P.forceShow; K.show = f ? (can.find((q) => q[0] === f) || (fl ? [f, 1] : null)) : can.length && Math.random() < (late ? (K.plan === 'reset' ? 0 : 1) : P.shK) * clamp(this.sk.k.flk * 1.3, 0.2, 1) * clamp(this.sk.q.rst, 0.6, 1.4) ? pickOf(can) : null; K.shT = K.t; }
      if (K.show && !K.rs && !c.onBall) { const T = SHOW[K.show[0]].T * K.show[1], rel = sub(ball.p, c.p), dd = len(rel), left = gD - len(flat(ball.v)) * T, z = ball.p[2] + ball.v[2] * T - 325 * T * T; if (left < 350 || (z < P.shLow - 50 && ball.v[2] < 0) || K.t - K.shT > 0.7) K.show = null; else if ((fl || late) && dd > 113 && dd < P.shNear && ((e) => e > 95 && e < P.shEnd)(len(add(rel, mul(sub(ball.v, c.v), T))))) { /* (car and ball fall together: where they will be to each other after the turn is known now) */ this.ch = K; this.seq = { kind: 'airshow', t: 0, way: K.show[0], k: K.show[1], flip: fl ? 1 : 0, dir: Math.random() < 0.5 ? 1 : -1 }; this.shows = (this.shows || 0) + 1; this.carry = null; this.runSeq(c, dt, out); return out; }
        else if (dd < 330 && c.boost > 3) { // not yet: a short burst to match the ball, so that they stay together through the turn
          const nr = norm(rel), dv = sub(sub(ball.v, c.v), mul(sub(mul(nr, P.shMeet), rel), 1 / T)), m = len(dv), dir = norm(dv), o = global.RLU.reorient(c, global.RLU.lookAt(dir, c.u), K.pro || (K.pro = {}), dt); out.pitch = o.pitch; out.yaw = o.yaw; out.roll = o.roll; out.throttle = 1; out.boost = m > 12 && dot(c.f, dir) > 0.9; K.spot = null; this.dbg = 'show-go'; return out; } } }
    if (P.flipReset && !K.rs && this.gotReset && hasFlip(c) && gD > 1900 && c.boost > 3) { // a flip won back: spent on the next one before anything else, some of the time
      if (this.ch !== K) { this.ch = K; K.chain = Math.random() < P.rsChain * this.sk.k.rst * clamp(this.sk.q.rst, 0.45, 1.5); K.chT = K.t; } if (K.cab && K.cT == null) { K.cT = K.t; K.chain = false; }
      if ((K.chain && K.t - K.chT < 0.5) || (K.cab && K.t - K.cT < 0.6)) { const tg = norm(flat(sub([clamp(ball.p[0] * 0.3, -600, 600), this.sign * GOAL_Y, 0], ball.p))); if (this.goReset(S, c, K, gD, tg, out, dt)) return out; } else K.chain = K.cab = false;
    }
    // the shot is looked for all the way in: meeting the ball a moment from now, can the goal be hit from there? The nearer,
    // the less it waits for a better one
    const mull = this.gotReset && S.tick - this.gotReset < 36 && K.shF !== this.gotReset; // (just off the ball: first a moment to think of something)
    if (P.carryLook && !mull && pred && K.t > 0.2 && gD < (P.flipReset && this.gotReset && hasFlip(c) ? P.fsLast : P.clFrom) && c.boost > 4 && (K.lk = (K.lk || 0) + 1) % 4 === 0) {
      let b = null; for (let t = 0.15; t <= 0.9; t += 0.15) { const q = ballAt(S, pred, t); if (q.p[2] < 130) break; const on = this.shotFrom(c, { p: q.p, v: q.v, t }); if (!b || on > b.on + 0.05) b = { on, t }; }
      if (b && b.on > clamp(0.3 + (gD - 1200) / 4000, 0.3, 0.9)) {
        this.carry = null; this.aer = { arrive: S.tick / 120 + b.t, jumping: false, timer: 0, doubleJump: false, el: 0.3, ro: {}, finish: true, dribble: false, shot: b.on }; return this.aerial(S, pred, c, out, dt);
      }
    }
    if (pred && K.t > 0.35 && (gD < (P.carryLook ? P.clLast : P.carryFinish) || K.t > P.carryMaxT - 0.6 || c.boost < 12) && this.sign * (ball.p[1] - c.p[1]) > -50) {
      const a = this.planAerial(c, pred, S, 1.2, false, true) || this.closeStrike(S, c);
      if (a) { a.jumping = false; a.finish = true; this.carry = null; this.aer = a; return this.aerial(S, pred, c, out, dt); }
    }
    // carried out wide near their goal: no way through there - across to the middle now (airTarget picks the cross)
    const offWall = this.wallAirT != null && S.tick / 120 - this.wallAirT < P.wcKeep && gD > P.wcIn; // (off the wall it starts out there: bring it in first)
    if (P.carryCross && P.airCross && !offWall && pred && K.t > 0.15 && Math.abs(ball.p[1]) > 1000 && this.sign * ball.p[1] > GOAL_Y - P.crossFrom && Math.abs(ball.p[0]) > P.crossWide + Math.max(0, GOAL_Y - this.sign * ball.p[1] - 1500) * 0.5) {
      const a = this.closeStrike(S, c); if (a) { a.finish = true; this.carry = null; this.aer = a; return this.aerial(S, pred, c, out, dt); }
    }
    // in range: is the shot on, from right here? The hit it would give by going at the ball now, against the one the goal needs
    if (P.shotOn > 0 && pred && K.t > 0.2 && gD < P.shotOnDist && c.boost > 4) {
      const tb = norm(sub(ball.p, c.p)), near = len(sub(ball.p, c.p)), rel = add(sub(c.v, ball.v), mul(tb, Math.sqrt(2 * 1300 * Math.max(20, near - 130))));
      const h = planHit(ball.p, ball.v, rel, this.sign);
      if (h && h.cost < P.shotOn && dot(h.dir, tb) > P.shotOnDot) { const a = this.closeStrike(S, c); if (a) { a.finish = true; a.plan = h; this.carry = null; this.aer = a; return this.aerial(S, pred, c, out, dt); } }
    }
    let toGoal = norm(flat(sub([clamp(ball.p[0] * P.carryMid, -600, 600), this.sign * GOAL_Y, 0], ball.p)));
    if (P.carryIn > 0) { // drifting off the line to the goal: push from the other side until it is back on it
      const sd = [toGoal[1], -toGoal[0], 0], off = dot(ball.v, sd), an = clamp(off / Math.max(600, len(flat(ball.v))) * P.carryIn, -0.8, 0.8); toGoal = norm(sub(toGoal, mul(sd, an)));
    }
    const ev = sub(ball.v, c.v); if (P.carryClimb > 0 && ball.p[2] < P.carryZ && gD > 2300 && K.t < 2.2 && c.boost > 20) ev[2] += P.carryClimb * clamp((P.carryZ - ball.p[2]) / 300, 0, 1) * (ball.v[2] < 450 ? 1 : 0); // up with it: a dribble worth the name
    const back = P.carryBack + clamp((len(ev) - P.carrySoft) * P.carryBackK, 0, 500); // hang back until the speeds match
    // with a flip won back and the goal in range: in behind the ball instead of under it, where the flip drives it forward
    const wind = P.flipReset && this.gotReset && hasFlip(c) && gD < P.fsFrom;
    const up = ball.p[2] < P.cfZ && gD > 2000 && c.boost > 12, dF = norm(add(mul(toGoal, up ? P.cfUpF : P.cfF), [0, 0, 1])), real = P.cfReal && !wind; // (the way the ball has to be pushed: it falls by itself, so mostly up, more so while climbing)
    const spot = real ? sub(ball.p, mul(dF, P.cfD)) : sub(sub(ball.p, mul(toGoal, wind ? P.fsBack : back)), [0, 0, wind ? P.fsBelow : P.carryBelow]);
    const e = sub(spot, c.p); K.spot = spot; K.bv = ball.v;
    // slipping away (it got ahead or off to the side): hit it on purpose - at goal in range, else forward and up -
    // rather than lose it
    if (pred && K.t > 0.3 && len(e) > P.carryLose * P.carrySlip && this.sign * (ball.p[1] - c.p[1]) > -50) {
      const a = this.planAerial(c, pred, S, 1.2, false, true) || this.closeStrike(S, c);
      if (a) { a.jumping = false; a.finish = true; this.carry = null; this.aer = a; return this.aerial(S, pred, c, out, dt); }
    }
    if (this.gotReset && hasFlip(c) && gD > 2600 && this.pp !== this.gotReset) { this.pp = this.gotReset; const l = Math.random(), kk = this.sk.k.flk; K.trick = P.forceTr || (l < P.muK * kk ? 'mustypop' : l < (P.muK + P.stK) * kk ? 'airstall' : null); }
    if (K.trick && !hasFlip(c)) K.trick = null;
    if (K.trick) { const rel = sub(ball.p, c.p), dd = len(rel); if (K.trick === 'airstall' ? dd > 118 && c.hitTick < S.tick - 5 && dd < 420 : dd > 118 && dd < 215 && rel[2] > 40 && !c.onBall && c.hitTick < S.tick - 5) { const st = K.trick === 'airstall'; this.seq = { kind: 'airtrick', t: 0, st }; if (st) this.did(K.trick); else this.will(K.trick, 0.45); K.trick = null; this.runSeq(c, dt, out); return out; } }
    if (this.mind && hasFlip(c) && this.takeFlip(S, c, gD, dt, out)) return out;
    if (this.mind) { if (!hasFlip(c) && !K.rs) { const q = this.seeLate(S, c, K, gD); if (q) { this.saw = (this.saw || 0) + 1; this.carry = null; if (q.seq) { this.shows = (this.shows || 0) + 1; this.seq = q.seq; this.runSeq(c, dt, out); return out; } this.aer = this.closeStrike(S, c); if (this.aer) { this.aer.finish = true; return this.aerial(S, pred, c, out, dt); } } } this.seeReset(S, c, K, gD); }
    // a flip in hand: into the ball the moment that is a shot
    if (P.flipReset && this.flipShot(S, c, gD, out)) return out;
    // (off the wall the ball is brought on toward the goal first)
    if (P.flipReset && !(this.wallAirT != null && S.tick / 120 - this.wallAirT < P.waPush) && this.goReset(S, c, K, gD, toGoal, out, dt)) return out;
    // stop when it got away, it's dropping onto the car's roof, boost ran out, or it has gone on long enough
    if (len(e) > P.carryLose || c.boost < 2 || K.t > P.carryMaxT || c.onGround) { this.carry = null; return out; }
    const a = real ? add(add(add(mul(e, P.cfKp), mul(sub(ball.v, c.v), P.cfKd)), [0, 0, 650]), mul(dF, up ? P.cfPushUp : P.cfPush)) : add(add(mul(e, P.carryKp), mul(ev, P.carryKd)), [0, 0, 650]);
    if (real) { const z = clamp(a[2], P.cfMinZ, 1010), hm = Math.sqrt(BOOST_PULL * BOOST_PULL - z * z), h = Math.hypot(a[0], a[1]), k = Math.min(1, hm / Math.max(1, h)); a[0] *= k; a[1] *= k; a[2] = z; } // (height first: gravity takes most of the thrust, forward gets the rest)
    const al = len(a), dir = norm(a);
    if (P.carryRLU) {
      // the full air-turn controller (much quicker to swing the nose up under the ball than the simple PD)
      const r = global.RLU.reorient(c, global.RLU.lookAt(dir, this.rollUp(K, c, dir, toGoal, gD > 2200 && !this.gotReset ? 9 : 0, dt)), K.ro || (K.ro = {}), dt); out.pitch = r.pitch; out.yaw = r.yaw; out.roll = r.roll;
    } else this.aim(c, dir, [0, 0, 1], out);
    if (real) { const need = Math.max(0, dot(a, c.f)); K.fe = clamp((K.fe || 0) + Math.min(need, BOOST_PULL * 1.2) / BOOST_PULL / 120, -0.05, 0.12); out.boost = dot(c.f, dir) > P.cfDot && need > 150 && (K.fe > 0.004 || c.boosting && K.fe > -0.01); if (c.boosting) K.fe -= 1 / 120; } // (feathered: on average the thrust that is needed)
    else out.boost = dot(c.f, dir) > P.carryDot && al > P.carryBoostMin;
    if (K.att === 'helicarry') { const now = S.tick / 120; if (K.hc == null) K.hc = now + 0.2; if (now > K.hc && now < K.hc + 0.5 && len(e) < 330 && !K.rs) { out.boost = false; out.pitch = 0; out.roll = 0; out.yaw = K.hd || (K.hd = Math.random() < 0.5 ? 1 : -1); K.ht = (K.ht || 0) + Math.abs(dot(c.w, c.u)) * dt; if (K.ht > 2.1 && !K.attD) { K.attD = 1; this.did('helicarry'); } if (K.attD) { this.attK = 'helicarry'; this.attAt = now; } } else if (now >= K.hc + 0.5) K.hc = now + 0.45; }
    out.throttle = 1; this.dbg = 'carry';
    return out;
  };
  /**
   * Going for a demo: a player not needed on the ball (the second man; the last man only with the ball in their half)
   * who is fast or has boost, with an opponent on the floor ahead within reach, sometimes commits to hitting them at
   * supersonic speed - aiming where they will be - and gives up if they get out of line, jump, or it takes too long.
   */
  Bot.prototype.demoHunt = function (S, c, role, out) {
    const H = this.hunt, now = S.tick / 120;
    if (H) {
      const q = S.cars[H.j], sp = len(c.v), d = len(flat(sub(q.p, c.p)));
      const tInt = d / Math.max(1600, sp), aimP = add(flat(q.p), mul(flat(q.v), tInt * 0.9));
      const ang = Math.abs(Math.atan2(dot(sub(aimP, c.p), c.r), dot(sub(aimP, c.p), c.f)));
      if (q.demoed || c.demoed || q.p[2] > 80 || !c.onGround || ang > (this.sk.q.agg > 1.6 ? 1.5 : 1.0) || now - H.at > P.demoMaxT * (this.sk.q.agg > 1.6 ? 1.6 : 1) || (c.boost < 1 && sp < 2150)) { this.hunt = null; this.huntCd = now + P.demoCooldown / clamp(this.sk.q.agg, 0.5, 2.2); return false; }
      this.dbg = 'demo';
      this.driveTo(c, aimP, MAXV, out, false); out.boost = c.boost > 0 && sp < 2290;
      return true;
    }
    if ((this.huntCd || 0) > now || !c.onGround || c.u[2] < 0.9 || (c.boost < (this.sk.q.agg > 1.6 ? 12 : 25) && len(c.v) < 2000)) return false;
    const mad = this.sk.q.agg > 1.6; if (mad ? role === 'back' && this.sign * S.ball.p[1] < -2600 : this.defending || (role === 'back' && this.sign * S.ball.p[1] < 0)) return false; // (an enforcer goes even then)
    this.huntTry = ((this.huntTry || 0) + 1) % 6; if (this.huntTry) return false; // looked at 20 times a second
    let best = null;
    S.cars.forEach((q, j) => {
      if (q.team === this.team || q.demoed || q.p[2] > 60) return;
      const to = flat(sub(q.p, c.p)), d = len(to), ang = Math.abs(Math.atan2(dot(to, c.r), dot(to, c.f)));
      if (d < 400 || d > P.demoRange * clamp(Math.sqrt(this.sk.q.agg), 0.6, 1.4) || ang > P.demoAng * (mad ? 1.4 : 1)) return;
      if (!best || d < best.d) best = { j, d };
    });
    if (!best) return false;
    this.huntCd = now + 0.5; // one roll per half second per opportunity
    if (Math.random() > P.demoChance * (0.5 + this.sk.s) * Math.pow(this.sk.q.agg, 2.2)) return false;
    this.hunt = { j: best.j, at: now };
    return this.demoHunt(S, c, role, out);
  };
  /** A front flip for speed on a long straight run (players flip whenever they aren't boosting toward somewhere far). */
  Bot.prototype.speedFlip = function (c, target, out) {
    const d = len(flat(sub(target, c.p))), fs = dot(c.v, c.f), ang = Math.abs(Math.atan2(dot(sub(target, c.p), c.r), dot(sub(target, c.p), c.f)));
    if (c.onGround && !out.boost && ang < P.speedFlipAng && fs > 1000 && fs < 2050 && d > P.speedFlipDist / clamp(this.sk.q.spe, 0.7, 2) && (this.flipCd || 0) <= 0 && Math.abs(c.u[2]) > 0.95) {
      this.flipCd = 1.6; this.startSeq('dodge', { fx: 1, rx: 0, speed: true }); return true;
    }
    return false;
  };
  Bot.prototype.kickoff = function (S, c, out, dt) {
    const ball = S.ball.p, d = len(flat(sub(ball, c.p)));
    // this kickoff's own touch: how quick off the mark (rating), where on the ball (a little either side)
    if (!this.kick) this.kick = { t: 0, wait: P.kickReact * (1 - this.sk.k.kic) + Math.random() * P.kickJitter, off: (Math.random() * 2 - 1) * P.kickAimJit };
    this.kick.t += dt || 1 / 120;
    if (this.kick.t < this.kick.wait) { out.throttle = 0; return out; }
    // aim a little off centre so the nose meets the ball on its near side, boost all the way, flip in at ~650
    const aimP = [ball[0] + (this.kick ? this.kick.off : 0), ball[1] - this.sign * 110, 0];
    this.driveTo(c, aimP, MAXV, out); out.boost = c.boost > 0;
    // a speed flip once it is up to speed and lined up (the skilled players)
    const fs = dot(c.v, c.f), ang = Math.atan2(dot(sub(aimP, c.p), c.r), dot(sub(aimP, c.p), c.f));
    if (P.kickSpeedflip && !this.kickSF && c.onGround && fs > P.sfSpeed && d > 1600 && Math.abs(ang) < 0.12 && this.sk.k.kic >= P.sfSkill) {
      this.kickSF = true; this.startSeq('speedflip', { dir: Math.sign(ang) || (Math.random() < 0.5 ? 1 : -1), f0: norm(flat(c.f)) }); return out;
    }
    if (d < 680 && c.onGround) { const l = norm(flat(sub(ball, c.p))); this.startSeq('dodge', { fx: 1, rx: clamp(dot(l, c.r) * P.kickFlipSide, -1, 1) }); }
    return out;
  };

  Bot.prototype.attack = function (S, pred, c, out, saving) {
    const ballNow = S.ball.p;
    if (len(flat(sub(ballNow, c.p))) > 900) { this.wantPop = Math.random() < odds(P.popChance, this.sk.q.aer) * (this.sk.s >= P.popSkill ? 1 : 0.3); this.wantPass = Math.random() < odds(P.passLook, this.sk.q.vis); this.noDodge = Math.random() > this.sk.flipShots; this.aimOff = gauss() * this.sk.aimSd; this.touchOff = gauss() * this.sk.touchSd; } // decided once per approach
    // the pop into an air dribble: the ball rolling close ahead, boost to carry it, room before their goal and no
    // one near - drive onto it and scoop it up (decided once per approach)
    if (P.airPop && this.wantPop && !saving && c.onGround && c.u[2] > 0.9 && c.boost >= P.popBoost && ballNow[2] < P.popMaxZ) {
      const toB = flat(sub(ballNow, c.p)), d = len(toB), ang = Math.atan2(dot(toB, c.r), dot(toB, c.f));
      const toGoal = len(flat(sub([0, this.sign * GOAL_Y, 0], ballNow))), relV = len(flat(sub(S.ball.v, c.v)));
      const opp = S.cars.filter((q) => q.team !== c.team && !q.demoed).reduce((m, q) => Math.min(m, len(flat(sub(q.p, ballNow)))), 1e9);
      const forward = this.sign * (S.ball.v[1] || 0) > -300; // not rolling back at our goal
      if (d < P.popDist && toGoal > P.popMinGoal && opp > P.popOpp && relV < P.popRelV && forward && Math.abs(ang) < 0.5) {
        this.dbg = 'pop';
        const bv = dot(flat(S.ball.v), norm(toB)), fv = dot(c.v, c.f), close = fv - bv; // closing speed along the line to it
        if (d < P.popAt && Math.abs(ang) < 0.25 && close < P.popClose) { this.wantPop = false; this.startSeq('pop'); this.runSeq(c, 1 / 120, out); return out; }
        // catch it up gently: a closing speed that falls off as the gap shrinks, steering onto it
        const want = bv + clamp((d - 150) * P.popK, 120, 900);
        out.steer = clamp(ang * 3, -1, 1); out.throttle = clamp((want - fv) / 250, -1, 1); out.boost = want - fv > 400 && c.boost > P.popBoost + 10;
        return out;
      }
    }
    // a high ball we can get to in the air: go up for it
    this.aerTry = ((this.aerTry || 0) + 1) % 4;
    if (c.onGround && c.boost > P.aerialMinBoost && this.aerTry === 0) { // (looked for 30 times a second)
      this.aerLater = null;
      const a = this.planAerial(c, pred, S);
      if (a) { this.aer = a; this.aerLater = null; return this.aerial(S, pred, c, out, 1 / 120); }
    }
    // a high ball dropping close ahead that the car can't go up to yet (it would have to climb near-vertically, or
    // boost back after overrunning it): hold back on the shot line at a take-off distance, so the aerial opens up
    if (P.aerialSetup && !saving && c.onGround && c.boost > 25 && !this.aerLater) {
      const hb = pred.find((q) => q.t > 0.3 && q.t < 2.6 && q.p[2] > P.setupMinZ);
      if (hb) {
        const dir = norm(flat(sub(this.airTarget(c, hb.p), hb.p))), D = (hb.p[2] - 100) * P.setupRatio;
        const spot = sub(flat(hb.p), mul(dir, D)), hd = len(flat(sub(hb.p, c.p))), toSpot = len(flat(sub(spot, c.p)));
        if (hd < D + P.setupNear && dot(norm(flat(sub(hb.p, c.p))), dir) > -0.2) {
          this.dbg = 'aer-setup';
          const fwd = dot(flat(sub(spot, c.p)), flat(c.f)), toB = flat(sub(hb.p, c.p)), ang = Math.atan2(dot(toB, c.r), dot(toB, c.f));
          const toS = flat(sub(spot, c.p)), angS = Math.atan2(dot(toS, c.r), dot(toS, c.f));
          if (toSpot > 150 && Math.abs(angS) > 2.0 && toSpot < 1200) { // behind and near: brake / back straight onto it, facing the ball
            const angB = Math.atan2(dot(toS, c.r), -dot(toS, c.f)); out.throttle = -1; out.steer = clamp(-angB * 2.5, -1, 1);
            if (-dot(c.v, c.f) > toSpot * 2.2) out.throttle = 0.3;
          } else if (toSpot > 150) this.driveTo(c, spot, clamp(toSpot * 2, 300, 1400), out, true);
          else { out.steer = clamp(ang * 2.5, -1, 1); out.throttle = clamp((clamp(fwd * 3, -400, 400) - dot(c.v, c.f)) / 300, -1, 1); }
          return out;
        }
      }
    }
    // a high ball we could only meet by floating down onto it: get under it first (a little back along the shot line)
    // and take off later so the car meets it climbing
    const AL = this.aerLater;
    if (!saving && c.onGround && AL && AL.until > S.tick / 120) {
      const dir = norm(flat(sub(AL.tgt, AL.p))), spot = sub(flat(AL.p), mul(dir, Math.min(700, AL.p[2] * 0.5)));
      this.driveTo(c, spot, MAXV, out, false);
      return out;
    }
    let r = this.reach(c, pred, P.reachZ) || { s: pred[pred.length - 1], t: pred[pred.length - 1].t }; // meet it where it can first be reached (a jump reaches ~500)
    // a bouncing ball: rather than drive under it and hope the jump is timed, take it low (just off the bounce) when
    // that is not much later - the way players wait for the bounce instead of chasing it in the air
    if (P.bounceWait > 0 && r.s.p[2] > P.groundZ) { const r0 = this.reach(c, pred, P.groundZ); if (r0 && r0.t - r.t < P.bounceWait) r = r0; }
    // a ball coming across in front of their goal (a centre, a rebound): read its path and meet it first time
    if (!saving && P.rcv && this.receive(S, pred, c, out)) return out;
    this.rcvPlan = null;
    if (saving) {
      // a save: if we are not between the ball and our goal, get there first (to where it will cross the line), then
      // meet it on the way out - never chase it from behind into our own net
      const entry = pred[pred.length - 1].p, ownY = -this.sign * GOAL_Y;
      const goalSide = this.sign * (r.s.p[1] - c.p[1]) > 150;
      if (!goalSide) {
        const spot = [clamp(entry[0], -700, 700), ownY + this.sign * 180, 0], d = len(flat(sub(spot, c.p)));
        this.driveTo(c, spot, MAXV, out);
        if (d < 300 && c.onGround) { const toB = sub(S.ball.p, c.p); out.steer = clamp(Math.atan2(dot(toB, c.r), dot(toB, c.f)) * 3, -1, 1); out.throttle = 0.4; }
        return out;
      }
    }
    if (saving && c.onGround) {
      // block it: a higher ball on its way in is met with a jump (or an aerial), not by driving under it
      const hi = pred.find((q) => q.p[2] > 170 && this.sign * (q.p[1] - c.p[1]) < 260 && len(flat(sub(q.p, c.p))) < 420);
      if (hi) {
        if (hi.p[2] > 420 && c.boost > 10) { const a = this.planAerial(c, pred, S); if (a) { this.aer = a; return this.aerial(S, pred, c, out, 1 / 120); } }
        if (hi.t < 0.55) { this.startSeq('jumpshot', { dodgeAt: hi.p[2] < 320 ? Math.max(0.22, hi.t - 0.1) : 0 }); return out; }
      }
    }
    // a ball up the side wall: drive up the wall to it (the ramp carries the car up), then hit it off the wall
    if (!saving && P.wallV2 && this.wallPlay(S, pred, c, out)) return out;
    if (!saving && !P.wallV2) {
      const wb = pred.find((q) => Math.abs(q.p[0]) > 3550 && q.p[2] > 250 && q.p[2] < 1600 && q.t < 2.2);
      if (wb && Math.abs(c.p[0]) > P.wallCarX && Math.sign(c.p[0]) === Math.sign(wb.p[0]) && this.sign * (wb.p[1] - c.p[1]) > -200) {
        const wx = Math.sign(wb.p[0]) * 4096, spot = [wx, wb.p[1] - this.sign * 160, Math.max(17, wb.p[2] - 60)];
        const d3 = sub(spot, c.p), onWall = Math.abs(c.u[0]) > 0.6;
        // on the wall the car's own frame does the steering (target in 3D), on the floor head for the foot of the wall
        const tgtW = onWall ? spot : [wx * 0.97, spot[1] - this.sign * 300, 0];
        this.driveTo(c, tgtW, MAXV, out, false);
        if (onWall && len(d3) < 260 && c.onGround) this.startSeq('dodge', { fx: 1, rx: 0 }); // off the wall into it
        return out;
      }
    }
    const bp = r.s.p, tgt = saving ? [Math.sign(bp[0] || 1) * 4096, bp[1] + this.sign * 2500, 300] : this.shotTarget(c, bp);
    let shot = norm(flat(sub(tgt, bp))); const passing = !saving && !!this.pl && !!this.pl.tg && tgt === this.pl.tg; // (a pass keeps its line)
    // a loose ball close by: don't drive round it for the perfect angle - hit it on through from where we are, bent
    // toward the target (as players do), unless that would send it back toward our own goal
    { const toB0 = norm(flat(sub(bp, c.p))), d0 = len(flat(sub(bp, c.p)));
      if (passing && P.passDirect && d0 < 2600) { const k = dot(toB0, shot); if (k < 0.9) shot = norm(add(toB0, mul(shot, 0.45))); } // (there quickly; the touch does the turning)
      else if (!saving && d0 < 1400 && dot(toB0, shot) < 0.5 && this.sign * toB0[1] > -0.35) shot = norm(add(toB0, shot));
      // close and not pointing back at our goal: take the touch straight through from here (no circling for the angle)
      if (!saving && !passing && d0 < P.directDist && this.sign * toB0[1] > (this.sign * bp[1] > P.directSafeY ? P.directMinY : 0.15)) shot = toB0; } // (back across the field only up in their half)
    // in shooting range: aim inside the posts - the line through the ball nearest the one we're already on (least turning)
    if (!saving && !passing && P.shootRange > 0 && len(flat(sub([0, this.sign * GOAL_Y, 0], bp))) < P.shootRange && this.sign * (bp[1] - c.p[1]) > -200) {
      const toB0 = norm(flat(sub(bp, c.p))), post = 893 - P.postMargin;
      const dl = norm(flat(sub([-post, this.sign * GOAL_Y, 0], bp))), dr = norm(flat(sub([post, this.sign * GOAL_Y, 0], bp)));
      const dc = norm(add(dl, dr)), half = Math.acos(clamp(dot(dc, dl), -1, 1));
      const sa = (u) => Math.atan2(dc[0] * u[1] - dc[1] * u[0], dot(dc, u)); // signed angle from the centre line
      const aT = sa(toB0), aL = sa(dl);
      const cone = Math.abs(aT) <= half ? toB0 : (Math.sign(aT) === Math.sign(aL) ? dl : dr);
      // can the car still turn onto that line before the ball? (turn needed x turning radius vs the distance left)
      // if not, take the nearest line it can make - between the aimed one and the one it is on
      const fs = Math.max(500, dot(c.v, c.f)), dleft = len(flat(sub(bp, c.p))), R = turnRadius(fs), hd = flat(c.f);
      shot = toB0;
      for (const k of [1, 0.75, 0.5, 0.25]) {
        const cand = norm(add(mul(cone, k), mul(toB0, 1 - k)));
        if (Math.acos(clamp(dot(hd, cand), -1, 1)) * R * P.feasK < dleft) { shot = cand; break; }
      }
      this.dbgShot = shot;
    }
    if (this.aimOff) { const ca = Math.cos(this.aimOff), sa = Math.sin(this.aimOff); shot = [shot[0] * ca - shot[1] * sa, shot[0] * sa + shot[1] * ca, 0]; } // (the player's aim on this one)
    // approach: behind the ball on the shot line, close in the last metres so the nose goes through its middle
    const dist = len(flat(sub(bp, c.p)));
    const back = clamp(dist * 0.45, 140, 900);
    const ap = sub(bp, mul(shot, back));
    // pros arrive fast and adjust late: at least ~1400 unless the ball is right there and slow
    // hit it hard: once lined up behind the ball, arrive at full speed (pros strike at 1500-2300 uu/s)
    const toB = norm(flat(sub(bp, c.p))), lined = dot(toB, shot) > 0.6 && dot(toB, flat(c.f)) > 0.85;
    const speed = passing && P.passDirect && bp[2] < 200 ? MAXV : bp[2] > 180 && r.t > 0.05 ? clamp((dist - 60) / r.t + 100, 400, MAXV) : lined ? MAXV : clamp(Math.max((dist - 80) / Math.max(0.05, r.t) + 150, dist > 700 ? P.atkSpeedFar : P.atkSpeedNear), 300, MAXV);
    const homeBall = P.defNoPad && this.sign * bp[1] + GOAL_Y < P.defNoPad && this.oppT != null && this.oppT < r.t + 0.5; // (no detour for boost with the ball in front of our goal and one of theirs on it)
    const pad = r.t > 1.0 && c.boost < P.padNeedAtk * (0.75 + 0.25 * this.sk.q.bst) && !homeBall ? this.padOnWay(c, S, ap, P.padNeedAtk * (0.75 + 0.25 * this.sk.q.bst)) : null;
    this.dbg = pad ? 'atk-pad' : speed < dot(c.v, c.f) - 150 ? 'atk-brake' : speed > dot(c.v, c.f) + 60 ? 'atk-accel' : 'atk-hold';
    this.driveTo(c, pad ? pad.p : dist < 450 ? sub(bp, mul(shot, P.finalBack)) : ap, pad ? MAXV : speed, out, r.t > 2.5 && c.boost < 40);
    if (dist > 2000) this.speedFlip(c, pad ? pad.p : ap, out);
    if (P.closeIn && !this.seq && c.onGround && c.u[2] > 0.95 && len(sub(ballNow, c.p)) < P.ciDist) this.closeIn(S, pred, c, shot, out, saving);
    if (this.seq) return out;
    // touch: dodge into a ball at bumper/roof height, or jump to meet a bouncing one
    const dn = len(sub(ballNow, c.p)), fwd = dot(norm(flat(sub(ballNow, c.p))), flat(c.f));
    // a flip into it only when the car is on the shot line (a flip from off the line sprays it wide), aimed at the point
    // behind the ball on that line
    const offLine = Math.abs(dot(norm(flat(sub(ballNow, c.p))), [-shot[1], shot[0], 0]));
    let onLine = offLine < P.flipAlign;
    if (P.flipPredict && c.onGround && dn < P.dodgeDist + 400) {
      // where will the flip meet it? the car runs straight on (it can't steer once flipping), the ball follows its path;
      // the offset across the nose at that moment decides the direction (OFFMAP) - flip only if that is the shot
      const rel = Math.max(300, dot(sub(c.v, S.ball.v), norm(flat(sub(ballNow, c.p))))), tc = Math.max(0, (dn - 150) / rel);
      let bq = pred[0]; for (const q of pred) { if (q.t <= tc) bq = q; else break; }
      const bAt = tc < (pred[0] ? pred[0].t : 0) ? ballNow : bq.p, cAt = add(c.p, mul(flat(c.v), tc)), latC = dot(sub(bAt, cAt), c.r);
      const dDeg = OFFMAP_DIR(Math.abs(latC)), outDir = Math.sign(latC) * dDeg / 57.3, shotDir = Math.atan2(dot(shot, c.r), dot(shot, flat(c.f)));
      onLine = dDeg !== null && Math.abs(outDir - shotDir) * 57.3 < P.flipErrTol;
    }
    if (c.onGround && dn < P.dodgeDist + (this.touchOff || 0) + Math.max(0, dot(c.v, c.f) - 1000) * 0.12 && dn > 170 && fwd > 0.8 && ballNow[2] < 230 && !this.noDodge && onLine && this.contactT(c, S) < P.flipTmax) {
      const hp = sub(ballNow, mul(shot, P.flipHitBack)), loc = norm(flat(sub(hp, c.p)));
      this.startSeq('dodge', { fx: 1, rx: clamp(dot(loc, c.r) * P.flipSideGain, -1, 1) });
    } else if (c.onGround && bp[2] > 180 && bp[2] < P.jumpMaxZ && fwd > 0.6) {
      // a bouncing ball: leave the ground so the car is at its height when it gets there (a double jump for the higher ones),
      // and flip into it at the last moment when one jump does it
      const j = this.jumpMeet(c, pred);
      // with boost and room (nobody there for a while), and not in front of their goal: take it up instead of hitting it
      // away - jump under it, no flip, and carry on into an air dribble
      const room = P.popUp && c.boost > P.popUpBoost && this.sign * bp[1] > -P.ownThird && (this.oppT == null || this.oppT > j?.t + P.popUpRoom) && len(flat(sub([0, this.sign * GOAL_Y, 0], bp))) > P.carryNotShot && dot(toB, [0, this.sign, 0]) > 0.3 && Math.random() < P.popUp;
      if (j) this.startSeq('jumpshot', { dodgeAt: j.dbl || room ? 0 : Math.max(0.22, j.t - 0.04), dbl: j.dbl, up: room });
    }
    return out;
  };

  /** The keeper against a high ball: the crossing point just in front of the line, how high it is there and when; if
   *  it is high and a jump reaches it, drive there and stop dead with the jump's time to spare (the block jump in save2's
   *  reactions does the rest); if the car cannot be set in time, fly to it. Returns out, or null (not a high ball). */
  /** Flying to a high shot: the first point of its path a take-off from right here gets the car to (run through in the head). */
  Bot.prototype.airSave = function (S, pred, c) {
    if (!c.onGround || c.u[2] < 0.9 || c.boost < 8 || (S.tick % 3)) return null;
    let best = null;
    for (let t = 0.3; t <= 1.8; t += 0.06) {
      const q = ballAt(S, pred, t), gd = this.sign * q.p[1] + GOAL_Y; if (gd < 20) break; if (q.p[2] < 200 || q.p[2] > 900) continue;
      const hp = sub(q.p, mul(norm([-Math.sign(q.p[0]) * 0.15, this.sign, 0.35]), 105)), dbl = q.p[2] > 330, m = this.rehearse(c, hp, t, dbl);
      if (m < P.asMiss) { best = { t, dbl }; break; }
    }
    return best ? { arrive: S.tick / 120 + best.t, jumping: true, timer: 0, doubleJump: best.dbl, el: 0, ro: {}, save: true } : null;
  };
  Bot.prototype.highSave = function (S, path, c, out) {
    const ownY = -this.sign * GOAL_Y, planeY = ownY + this.sign * P.kHighDepth;
    let x = null;
    for (const q of path) if (this.sign * (q.p[1] - planeY) <= 0) { x = q; break; }
    if (!x || x.p[2] < P.kHighZ || Math.abs(x.p[0]) > 1000) return null;
    const up = tUp(x.p[2]), spot = [clamp(x.p[0] * 0.95, -760, 760), planeY, 17];
    const d = len(flat(sub(spot, c.p))), tSet = x.t - (up === Infinity ? 0.8 : up) - P.kHighSpare;
    if (P.airSave && (up === Infinity || this.timeTo(c, spot) + P.asEarly > tSet)) { const a = this.airSave(S, this.pred, c); if (a) { this.aer = a; this.dbg = 'air-save'; return this.aerial(S, this.pred, c, out, 1 / 120); } }
    if (up === Infinity || this.timeTo(c, spot) > tSet) {
      if (c.boost > P.kAirBoost) { const a = this.planAerial(c, path, S, 0, true); if (a) { this.aer = a; return this.aerial(S, path, c, out, 1 / 120); } }
      if (up === Infinity) return null;
    }
    const fs = dot(c.v, c.f);
    if (d > P.kHighStop) { this.dbg = 'kh-go'; this.driveTo(c, spot, clamp(d / Math.max(0.2, tSet) + 300, 400, MAXV), out, false);
      if (d < 600 && Math.abs(fs) > d * 2.2) { out.throttle = -Math.sign(fs); out.boost = false; } // brake into the spot
      return out; }
    this.dbg = 'kh-set'; out.steer = 0; out.boost = false; out.throttle = Math.abs(fs) > 40 ? -Math.sign(fs) : 0; // stand still
    return out;
  };
  /** A keeper's block: would jumping now (single, else double) put the car's body in the ball's way, whichever way the
   *  car faces? (A car set sideways on its line blocks with its long side; it only has to go up at the right time.) */
  Bot.prototype.jumpBlock = function (c, pred) {
    if (len(flat(c.v)) > P.kBlockMaxV) return null; // set, or nearly: a car still driving fast jumps past it
    const vx = c.v[0], vy = c.v[1];
    for (const dbl of [false, true]) {
      for (const q of pred) {
        if (q.t > (dbl ? 1.1 : 0.75)) break;
        if (q.p[2] < P.saveJumpMinZ) continue;
        const dz = q.p[2] - jumpZ(q.t, dbl);
        if (dz < 0 || dz > P.kBlockDz) continue;
        const ex = q.p[0] - (c.p[0] + vx * q.t), ey = q.p[1] - (c.p[1] + vy * q.t);
        if (Math.abs(ex * c.f[0] + ey * c.f[1]) < P.kBlockLong && Math.abs(ex * c.r[0] + ey * c.r[1]) < P.kBlockWide) return { t: q.t, dbl };
      }
    }
    return null;
  };
  /** Would jumping now (single, else double) put the car on the ball? Simulates the jump against the predicted path: {t, dbl} or null. */
  Bot.prototype.jumpMeet = function (c, pred, minZ, fwdMax) {
    const vx = c.v[0], vy = c.v[1];
    for (const dbl of [false, true]) {
      for (const q of pred) {
        if (q.t > (dbl ? 1.1 : 0.75)) break;
        if (minZ && q.p[2] < minZ) continue;
        const zc = jumpZ(q.t, dbl), dz = q.p[2] - zc;
        if (dz < 20 || dz > 140) continue;
        const ex = q.p[0] - (c.p[0] + vx * q.t), ey = q.p[1] - (c.p[1] + vy * q.t);
        // ball ahead of the nose (within reach of it), not off to the side
        const fwdE = ex * c.f[0] + ey * c.f[1], latE = ex * c.r[0] + ey * c.r[1];
        if (Math.abs(latE) < 80 && fwdE > -20 && fwdE < (fwdMax || 160)) return { t: q.t, dbl };
      }
    }
    return null;
  };
  /**
   * Receiving a centre: the ball is rolling across in front of their goal. Pick the moment on its path where the car can
   * be lined up behind it on a line that - with the ball's own motion added - sends it into the goal; get to the start of
   * that line on time (not early: an early car has to brake and circle), then run through it, flipping in at the end.
   * Returns true when it has the car (out is set), false when this isn't such a ball.
   */
  /**
   * The last metres on the ground: will the car really touch the ball? Every combination of a few steering angles and
   * speeds is driven in the head for the next second against the ball's path (car box against ball), and the one whose
   * touch is best - soon, hard, along the shot line, never toward our own net - is taken. Looked at 30 times a second.
   * Where no driving gets there but a flip to the side or ahead does, it flips into it. Returns true when it steers.
   */
  const thrAcc = (v) => (v < 0 ? 3500 : v < 1400 ? 1600 - v * 1.029 : v < 1410 ? 16 * (1410 - v) : 0); // the throttle's push at a speed
  const boxGap = (px, py, f, z, b) => { // ball surface to car box, car upright at (px, py, z) with heading f
    const x = b[0] - px, y = b[1] - py, l = Math.max(0, Math.abs(x * f[0] + y * f[1] - 13.9) - 59), w = Math.max(0, Math.abs(x * f[1] - y * f[0]) - 42.1), h = Math.max(0, Math.abs(b[2] - z - 20.8) - 18.1);
    return Math.sqrt(l * l + w * w + h * h) - 91.5;
  };
  const CI_N = 20, CI_DT = 0.05, CI_ST = [0, -0.35, 0.35, -0.7, 0.7, -1, 1], CI_TH = [2, 1, 0, -1]; // boost, throttle, coast, brake
  Bot.prototype.closeIn = function (S, pred, c, shot, out, saving) {
    const M = this.ci || (this.ci = { n: 0 }), now = S.tick;
    if (M.at == null || now - M.at >= 4 || now < M.at) {
      M.at = now; M.go = null; M.flip = null;
      const B = []; for (let i = 0; i <= CI_N; i++) B.push(ballAt(S, pred, i * CI_DT));
      const f0 = norm(flat(c.f)), v0 = dot(c.v, c.f), yr0 = dot(c.w, c.u);
      let best = null, near = 1e9;
      const rate = (x, y, f, v, b, t) => { // how good a touch here is
        const n = norm([b.p[0] - x, b.p[1] - y, 0]), cl = (f[0] * v - b.v[0]) * n[0] + (f[1] * v - b.v[1]) * n[1];
        const after = b.v[1] * this.sign + n[1] * this.sign * Math.max(0, cl) * 1.2; // which way it will go
        return 2 + dot(n, shot) * P.ciAlign + Math.min(1, cl / 2000) * P.ciPower - t * P.ciTime - (after < -200 && !saving ? Math.min(2, -after / 700) : 0);
      };
      for (const th of CI_TH) {
        if (th === 2 && c.boost < 3) continue;
        for (const st of CI_ST) {
          let x = c.p[0], y = c.p[1], f = f0, v = v0, w = yr0, mg = 1e9;
          for (let i = 1; i <= CI_N; i++) {
            const want = st * v / turnRadius(v); w += (want - w) * 0.5; // (the turn builds up)
            const a = w * CI_DT, ca = Math.cos(a), sa = Math.sin(a); f = [f[0] * ca + f[1] * -sa, f[0] * sa + f[1] * ca, 0];
            v += (th === 2 ? 992 + thrAcc(v) : th === 1 ? thrAcc(v) : th === 0 ? -Math.sign(v) * 525 : v > 0 ? -3500 : -900) * CI_DT; v = clamp(v, -600, th === 2 ? 2300 : Math.max(1410, v0));
            if (th === -1 && v < 0 && v0 > 0) v = Math.max(v, 0);
            x += f[0] * v * CI_DT; y += f[1] * v * CI_DT;
            const b = B[i], g = boxGap(x, y, f, 17, b.p); if (g < mg) mg = g;
            if (g < P.ciDeep) { const r = rate(x, y, f, v, b, i * CI_DT) - Math.abs(st) * 0.05 + (M.st === st && M.th === th ? 0.12 : 0); if (!best || r > best.r) best = { r, st, th, t: i * CI_DT }; break; }
          }
          if (mg < near) near = mg;
        }
      }
      if (best && best.r > P.ciMin) { M.go = best; M.st = best.st; M.th = best.th; }
      else {
        M.st = null;
        // no way to drive onto it: a flip to the side, diagonal or ahead that gets there?
        if (P.ciFlip && near > 0 && near < 260 && (this.flipCd || 0) <= 0) {
          const rt = [f0[1], -f0[0], 0]; let bf = null; const R0 = dot(rt, c.r) < 0 ? mul(rt, -1) : rt;
          for (const [fx, rx] of [[0, 1], [0, -1], [0.7, 0.7], [0.7, -0.7], [1, 0], [-0.6, 0.8], [-0.6, -0.8]]) {
            const k = flipPush(fx, rx, len(flat(c.v))), d = add(mul(f0, k[0]), mul(R0, k[1])), dn = norm(d); let x = c.p[0], y = c.p[1], vx = c.v[0], vy = c.v[1];
            for (let i = 1; i <= 13; i++) {
              const t = i * CI_DT; if (i === 3) { vx += d[0]; vy += d[1]; const sp = Math.hypot(vx, vy); if (sp > MAXV) { vx *= MAXV / sp; vy *= MAXV / sp; } } x += vx * CI_DT; y += vy * CI_DT;
              const z = flipZ(t), b = B[i];
              if (i > 2 && boxGap(x, y, f0, Math.max(17, z), b.p) < P.ciFlipDeep) { const n = norm([b.p[0] - x, b.p[1] - y, 0]), r = rate(x, y, [vx, vy, 0], 1, b, t); if (dot(n, dn) > 0.2 && r > P.ciMin && (!bf || r > bf.r)) bf = { r, fx, rx }; break; }
            }
          }
          M.flip = bf;
        }
      }
    }
    if (M.flip) { const F = M.flip; M.flip = null; this.flipCd = 0.8; this.startSeq('dodge', { fx: F.fx, rx: F.rx }); if (this.seq) { this.dbg = 'lunge'; return true; } }
    if (!M.go) return false;
    out.steer = M.go.st; out.throttle = M.go.th > 0 ? 1 : M.go.th; out.boost = M.go.th === 2 && c.boost > 0; out.handbrake = false; this.dbg = 'close-in';
    return true;
  };
  /**
   * A shot on its way in, played through in the head: from every way of driving on (steering, speed), staying on the wheels,
   * or a jump, a double jump or a dive to any side now or a moment later - does the car's body get onto its path before the
   * line? The surest of those is done: a flat block rather than a graze, the ball sent out rather than on. Returns true
   * when there is one (30 looks a second; a jump is started only at its moment).
   */
  const SV_ST = [0, -0.5, 0.5, -1, 1], SV_TH = [2, 1, -1], SV_AT = [0, 2, 5, 9, 14], SV_DT = 1 / 60;
  // the ways off the ground: [flip ahead, flip to the right, kind] - the height by quarter step is worked out once
  const SV_MOVES = [[0, 0, 'jump'], [0, 0, 'dbl']].concat([[1, 0], [0.7, 0.7], [0.7, -0.7], [0, 1], [0, -1], [-0.7, 0.7], [-0.7, -0.7], [-1, 0]].map((d) => [d[0], d[1], 'dive']));
  const SV_Z = { jump: [], dbl: [], dive: [] };
  for (let i = 0; i < 80; i++) { const t = i * SV_DT; SV_Z.jump.push(Math.max(17, jumpZ(t, false))); SV_Z.dbl.push(Math.max(17, jumpZ(t, true))); SV_Z.dive.push(flipZ(t)); }
  Bot.prototype.saveMove = function (S, pred, c, out) {
    if (!c.onGround || c.u[2] < 0.95) return false;
    const M = this.svm || (this.svm = {}), now = S.tick;
    if (M.at == null || now - M.at >= 5 || now < M.at) {
      M.at = now; const was = M.go; M.go = null;
      const X = [], Y = [], Z = []; let a = { p: S.ball.p, t: 0 }, qi = 0; // the ball, 60 looks a second, until it is over the line
      for (let i = 0; i < 100; i++) {
        const t = i * SV_DT; while (qi < pred.length && pred[qi].t < t) a = pred[qi++];
        const q = pred[qi]; if (!q) break; const k = (t - a.t) / Math.max(1e-4, q.t - a.t), y = a.p[1] + (q.p[1] - a.p[1]) * k; if (-this.sign * y > GOAL_Y + 40) break;
        X.push(a.p[0] + (q.p[0] - a.p[0]) * k); Y.push(y); Z.push(a.p[2] + (q.p[2] - a.p[2]) * k);
      }
      const n = X.length; if (n < 6) return false;
      const f0 = norm(flat(c.f)), hr = f0[1] * c.r[0] - f0[0] * c.r[1] < 0 ? -1 : 1, v0 = dot(c.v, c.f); let best = null;
      // one way of moving from (x, y), heading (fx, fy), from step i0: the deepest the ball's path cuts into the car
      const reach = P.svReach * (0.5 + 0.5 * this.sk.k.sav);
      const judge = (kind, mx, my, i0, x, y, fx, fy, v, st, th) => {
        const H = kind ? SV_Z[kind] : null, pu = kind === 'dive' ? flipPush(mx, my, Math.abs(v)) : [0, 0], dx = fx * pu[0] + fy * hr * pu[1], dy = fy * pu[0] - fx * hr * pu[1], lim = 175 + (H ? reach : 0); let deep = 0, at = -1, nx = 0, ny = 0;
        for (let i = i0; i < n && i - i0 < 78; i++) {
          const t = (i - i0) * SV_DT, u = t > 0.1 ? t - 0.1 : 0, rx = X[i] - x - fx * v * t - dx * u, ry = Y[i] - y - fy * v * t - dy * u;
          if (rx > lim || rx < -lim || ry > lim || ry < -lim) { if (at >= 0) break; const far = Math.max(Math.abs(rx), Math.abs(ry)) - lim; if (far > 200) i += Math.min(6, Math.floor(far / 110)); continue; } // (nothing closes faster than ~6500 a second)
          const l = Math.max(0, Math.abs(rx * fx + ry * fy - 13.9) - 59), w = Math.max(0, Math.abs(rx * fy - ry * fx) - 42.1), h = Math.max(0, Math.abs(Z[i] - (H ? H[i - i0] : 17) - 20.8) - 18.1), g = Math.sqrt(l * l + w * w + h * h) - 91.5 - (H ? Math.min(reach, 0.5 * P.svAcc * u * u) : 0); // (what he can still steer up there)
          if (g < deep) { deep = g; if (at < 0) at = i; nx = rx; ny = ry; } else if (at >= 0) break;
        }
        if (at < 0 || deep > -P.svDeep) return;
        const o = ny * this.sign / Math.max(1, Math.hypot(nx, ny)); if (o < -0.5) return;
        const r = Math.min(1, -deep / 60) * 0.8 + o * 0.8 - at * SV_DT * 0.5 - (kind ? 0.25 : 0) - i0 * 0.004 + (was && was.st === st && was.th === th && was.kind === kind ? 0.15 : 0);
        if (!best || r > best.r) best = { r, st, th, kind, mx, my, k: i0 };
      };
      for (const th of SV_TH) { if (th === 2 && c.boost < 3) continue; for (const st of SV_ST) {
        let x = c.p[0], y = c.p[1], fx = f0[0], fy = f0[1], v = v0, w = dot(c.w, c.u);
        for (let k = 0; k * 3 < n && k < 24; k++) {
          const i0 = k * 3;
          if (SV_AT.includes(k) && !(k === 0 && (st || th !== 1))) for (const m of SV_MOVES) judge(m[2], m[0], m[1], i0, x, y, fx, fy, v, st, th);
          const rx = X[i0] - x, ry = Y[i0] - y; if (rx * rx + ry * ry < 160000) { const had = best && best.r; judge(null, 0, 0, i0, x, y, fx, fy, v, st, th); if (best && best.r !== had && !best.kind && best.k === i0) break; }
          const want = st * v / turnRadius(v); w += (want - w) * 0.5; const a = w * CI_DT, ca = Math.cos(a), sa = Math.sin(a), gx = fx * ca - fy * sa; fy = fx * sa + fy * ca; fx = gx;
          v += (th === 2 ? 992 + thrAcc(v) : th === 1 ? thrAcc(v) : v > 0 ? -3500 : -1200) * CI_DT; v = clamp(v, -1400, th === 2 ? 2300 : Math.max(1410, v0));
          x += fx * v * CI_DT; y += fy * v * CI_DT;
        }
      } }
      M.go = best;
      if (best && best.kind && best.k === 0) {
        M.go = null; this.dbg = 'save-' + best.kind;
        this.seq = best.kind === 'dive' ? { kind: 'dodge', t: 0, fx: best.mx, rx: best.my } : { kind: 'jumpshot', t: 0, dodgeAt: 0, dbl: best.kind === 'dbl' }; return true;
      }
    }
    if (!M.go) return false;
    out.steer = M.go.st; out.throttle = M.go.th > 0 ? 1 : M.go.th; out.boost = M.go.th === 2 && c.boost > 0; out.handbrake = false; this.dbg = 'save-move';
    return true;
  };
  Bot.prototype.receive = function (S, pred, c, out) {
    const now = S.tick / 120;
    if (this.rcvOffUntil && now < this.rcvOffUntil) return false;
    // (a team game only: in 1v1 there is nobody to centre it, and waiting for the ball gives the other player time)
    if (!c.onGround || c.u[2] < 0.9 || len(flat(S.ball.v)) < P.rcvMinV || !S.cars.some((q, j) => j !== this.i && q.team === this.team)) { this.rcvPlan = null; return false; }
    const sp0 = Math.max(0, dot(c.v, c.f)), boosty = c.boost > 10;
    const acc = boosty ? 1500 : 650, vmax = boosty ? MAXV : 1410;
    const cover = (t) => { if (t <= 0) return 0; const tA = Math.max(0, (vmax - sp0) / acc); return t < tA ? sp0 * t + 0.5 * acc * t * t : sp0 * tA + 0.5 * acc * tA * tA + vmax * (t - tA); };
    const line = (q) => {
      const toGoal = this.sign * (this.sign * GOAL_Y - q.p[1]);
      if (q.p[2] > P.rcvMaxZ || toGoal < P.rcvMinD || toGoal > P.shootRange || Math.abs(q.p[0]) > 3200) return null;
      const aim = [clamp(q.p[0] * 0.35, -P.rcvAimX, P.rcvAimX), this.sign * GOAL_Y, 0], g = norm(flat(sub(aim, q.p)));
      const n = norm(sub(mul(g, P.rcvU), mul(flat(q.v), P.rcvComp)));
      if (dot(n, g) < 0.5) return null;
      const C = sub(flat(q.p), mul(n, P.rcvOff)), A = sub(C, mul(n, P.rcvRun)), toA = flat(sub(A, c.p)), dA = len(toA);
      const hd = norm(flat(c.f)), dA1 = dA > 1 ? mul(toA, 1 / dA) : n;
      const turn = Math.acos(clamp(dot(hd, dA1), -1, 1)) + Math.acos(clamp(dot(dA1, n), -1, 1));
      const path = dA + turn * turnRadius(Math.max(900, sp0)) * P.rcvTurnK + P.rcvRun;
      return { q, n, C, A, path };
    };
    let plan = null;
    // keep the plan made earlier (the same moment on the ball's path) while it still works
    if (this.rcvPlan && this.rcvPlan.T - now > 0.05) {
      const tq = this.rcvPlan.T - now, q = pred.reduce((b, x) => (Math.abs(x.t - tq) < Math.abs(b.t - tq) ? x : b), pred[0]);
      const L = q && line(q);
      if (L) {
        // already on the run: what is left is the run to the ball
        const e = sub(flat(c.p), L.C), al = dot(e, L.n), onRun = dot(norm(flat(c.f)), L.n) > P.rcvAlign - 0.1 && Math.abs(dot(e, [-L.n[1], L.n[0], 0])) < P.rcvLat * 2 && al < 0;
        if ((onRun ? -al : L.path) < cover(tq) * 1.15 + 300) plan = Object.assign(L, { T: this.rcvPlan.T });
      }
    }
    if (!plan) {
      for (const q of pred) {
        if (q.t < P.rcvMinT) continue; if (q.t > P.rcvMaxT) break;
        const L = line(q); if (!L) continue;
        if (L.path < cover(q.t - P.rcvReact)) { plan = Object.assign(L, { T: now + q.t }); break; }
      }
    }
    if (!plan) { this.rcvPlan = null; return false; }
    // the meeting keeps slipping later (we can't get there as planned): play it the ordinary way for a while
    plan.T0 = this.rcvPlan && this.rcvPlan.T0 != null ? this.rcvPlan.T0 : plan.T;
    if (plan.T - plan.T0 > P.rcvSlip) { this.rcvPlan = null; this.rcvOffUntil = now + 1.5; return false; }
    this.rcvPlan = plan;
    const rem = plan.T - now, n = plan.n, e = sub(flat(c.p), plan.C), along = dot(e, n), lat = dot(e, [-n[1], n[0], 0]);
    const aligned = dot(norm(flat(c.f)), n) > P.rcvAlign && Math.abs(lat) < P.rcvLat && along < -60, perp = [-n[1], n[0], 0];
    let tgt;
    if (along > -150) tgt = add(sub(plan.C, mul(n, P.rcvRun)), mul(perp, Math.sign(lat || 1) * 300)); // level with it or past: loop back behind
    else { const look = clamp(Math.abs(lat) * P.rcvLookK + 250, 300, 1400); tgt = add(plan.C, mul(n, Math.min(along + look, 0) + (aligned ? 300 : 0))); } // follow the line in
    const left = -along + Math.abs(lat) * 0.6;
    const speed = clamp(left / Math.max(0.05, rem - (aligned ? 0 : P.rcvEarly)) + 100, aligned ? P.rcvMinHit : P.rcvMinSet, MAXV);
    this.dbg = aligned ? 'rcv-run' : 'rcv-set'; this.driveTo(c, tgt, speed, out);
    if (aligned) {
      const dn = len(sub(S.ball.p, c.p));
      if (P.rcvFlip && !this.noDodge && dn < P.dodgeDist + Math.max(0, sp0 - 1000) * 0.12 && -along < 260 + sp0 * 0.12 && Math.abs(lat) < 70 && S.ball.p[2] < 200) this.startSeq('dodge', { fx: 1, rx: clamp(lat / -120, -0.4, 0.4) });
    }
    return true;
  };
  /** Where the car's origin must be to hit the ball toward `tgt`: short of its centre on the far side from the target. */
  const hitPoint = (bp, tgt, off) => sub(bp, mul(norm(sub(tgt, bp)), off));
  /** An aerial's hit point: the game flattens the upward part of a hit, so the car strikes from further below the
   *  line it wants the ball to take (the vertical part of the direction steepened by P.aerialZComp). */
  const airHitPoint = (bp, tgt, off) => { const d = sub(tgt, bp); return sub(bp, mul(norm([d[0], d[1], d[2] * P.aerialZComp]), off)); };
  /** The direction to hit a moving ball so it leaves toward tgt: a touch adds to the velocity it already has, so the
   *  push is the velocity wanted (toward tgt at shot speed) minus the ball's own - hit along that, not along the line
   *  to the target. Returned as a point beyond the ball in that direction, for airHitPoint. */
  /** Planning a hit into the goal. An air touch changes the ball's velocity by about HIT_K times the closing speed, along the
   *  contact direction (its height flattened by HIT_Z) with a little of the closing direction (physics/validate/airhits.js).
   *  So for the closing velocity `rel` it will have, look over the flights (time, spot in the goal) for the one whose change of
   *  velocity is the one this hit can give, from a side the car can reach. Returns { dir: car-to-ball direction to hit with,
   *  J: the change, cost } or null when no flight goes in. */
  const HIT_K = 1.15, HIT_Z = 0.6;
  /** How far the car's origin is from the ball's centre when they touch, the ball lying in direction d from it: the hitbox
   *  (118 x 84 x 36, 14 ahead of and 21 above the origin) turned the way the car is. */
  const touchDist = (c, d) => {
    const f = dot(d, c.f), r = dot(d, c.r), u = dot(d, c.u); let lo = 60, hi = 190;
    for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2, x = Math.max(0, Math.abs(f * m - 13.9) - 59), y = Math.max(0, Math.abs(r * m) - 42.1), z = Math.max(0, Math.abs(u * m - 20.8) - 18.1); if (x * x + y * y + z * z > 91.25 * 91.25) hi = m; else lo = m; }
    return hi;
  };
  const planHit = (bp, bv, rel, sign, maxT, was) => { // was: the plan of a moment ago, kept unless another is clearly better
    const sp = Math.max(250, len(rel)), rh = norm(rel), dy = sign * GOAL_Y - bp[1]; let best = null;
    for (let T = 0.2; T <= (maxT || 2.4); T += T < 1 ? 0.05 : 0.1) {
      if (Math.abs(dy) / T > 4200) continue;
      for (const gx of [-620, -310, 0, 310, 620]) for (const gz of [170, 380]) {
        const J = [(gx - bp[0]) / T - bv[0], dy / T - bv[1], (gz - bp[2]) / T + 325 * T - bv[2]], n = len(J), al = n > 1 ? dot(J, rh) / n : 1;
        const cost = Math.abs(n / (HIT_K * sp) - 1) * 1.2 + Math.max(0, 0.75 - al) * 2.2 + T * 0.12 - (was && was.gx === gx && was.gz === gz ? 0.35 : 0);
        if (!best || cost < best.cost) best = { J, n, cost, T, gx, gz };
      }
    }
    if (!best) return null;
    const u = mul(best.J, 1 / Math.max(1, best.n)), d = sub(u, mul(rh, 0.25)); best.dir = norm([d[0], d[1], d[2] / HIT_Z]); best.u = u;
    return best;
  };
  const pushTarget = (bp, bv, tgt, vArr, sign, mem) => {
    if (P.planHits && bv && vArr && tgt[1] * sign > GOAL_Y) { const h = planHit(bp, bv, sub(vArr, bv), sign, 0, mem && mem.plan); if (mem) mem.plan = h; if (h && h.cost < P.planCost) return add(bp, mul(norm([h.dir[0], h.dir[1], h.dir[2] / P.aerialZComp]), 1000)); }
     if (!P.hitComp || !bv) return tgt; const J = sub(mul(norm(sub(tgt, bp)), P.shotSpeed), mul(bv, P.hitComp)); return add(bp, mul(norm(J), 1000)); };
  /** Where an air touch should send the ball: at goal when close enough to shoot, otherwise on and slightly up (a pass /
      clear that keeps the ball in the air, as real air touches mostly are; replays: median ~+9 degrees). */
  Bot.prototype.airTarget = function (c, bp, vApp) {
    const tgt = this.shotTarget(c, bp), toGoal = this.sign * (this.sign * GOAL_Y - bp[1]);
    // out wide near their goal there is no shot: across the front of the goal instead, to the teammate coming in
    if (P.airCross && toGoal < P.crossFrom && Math.abs(bp[0]) > P.crossWide + Math.max(0, toGoal - 1500) * 0.5) {
      const m = this.S ? this.S.cars.filter((q, j) => j !== this.i && q.team === this.team && !q.demoed && Math.abs(q.p[0]) < 2200 && this.sign * (this.sign * GOAL_Y - q.p[1]) < 5000)[0] : null;
      const q = [m ? clamp(m.p[0] + m.v[0] * 0.6, -900, 900) : -Math.sign(bp[0]) * 250, this.sign * (GOAL_Y - P.crossOut), 0], T = len(flat(sub(q, bp))) / 1700; q[2] = P.crossZ + 325 * T * T; q.pass = true; return q;
    }
    if (toGoal < P.airShootDist && Math.abs(bp[0]) < 2600 && this.sign * (tgt[1] - bp[1]) > 0 && tgt[1] * this.sign > GOAL_Y) return tgt;
    let h = norm(flat(sub(tgt, bp)));
    // not a shot (a pass / a clear up the field): send it near the way the car is travelling - its own speed carries
    // the ball that way anyway - within P.passBend of the ideal line, and never back toward our goal
    if (vApp && len(flat(vApp)) > 300) {
      const va = norm(flat(vApp)), a = Math.atan2(h[0] * va[1] - h[1] * va[0], dot(h, va)), lim = P.passBend / 57.3;
      if (Math.abs(a) > lim) {
        const r = a - Math.sign(a) * lim, cr = Math.cos(r), sr = Math.sin(r), h2 = [h[0] * cr - h[1] * sr, h[0] * sr + h[1] * cr, 0];
        if (this.sign * h2[1] > -0.2) h = h2;
      }
    }
    return add(bp, [h[0] * 1000, h[1] * 1000, 1000 * P.airLift]);
  };
  /**
   * Find an aerial (RLUtilities' viability test, js/phys/rlu.js): the first predicted ball position this car can fly to
   * in time with the boost it has, that sends the ball the right way. Returns the plan or null.
   */
  Bot.prototype.rehearse = function (c, hp, T, dbl) {
    // The flight run through in the head before going: jump(s), the nose turning toward the push needed at the rate a
    // car turns, thrust along it while the boost lasts (with the air control help). Returns how far off the car would be.
    const dt = 1 / 30, help = P.assistAcc * (1 - P.assistSkill * (1 - this.sk.k.aer)) * P.rehHelp;
    let p = c.p, v = c.v, f = c.f, boost = c.boost, w = 0;
    if (c.onGround) v = add(v, mul(c.u, 292));
    for (let t = 0; t < T - 1e-6; t += dt) {
      const left = T - t, need = mul(sub(sub(hp, add(p, mul(v, left))), [0, 0, -0.5 * G * left * left]), 2 / (left * left)), n = len(need);
      let a = [0, 0, -G];
      if (c.onGround && t < 0.2) a = add(a, mul(c.u, 1458));
      if (c.onGround && dbl && t < 0.25 && t + dt >= 0.25) v = add(v, mul(c.u, 292));
      if (n > 1 && t > (c.onGround ? 0.06 : 0)) {
        const d = mul(need, 1 / n), ang = Math.acos(clamp(dot(f, d), -1, 1));
        w = Math.min(P.rehTurn, w + P.rehTurnAcc * dt); // (the turn builds up)
        const k = ang < 1e-3 ? 1 : Math.min(1, w * dt / ang); f = norm(add(mul(f, 1 - k), mul(d, k)));
        const al = dot(f, d); if (al > 0.7 && boost > 0 && n > 120) { a = add(a, mul(f, Math.min(n * 1.15, 992 + help))); boost -= 33.3 * dt * Math.min(1, n / 700); }
      }
      v = add(v, mul(a, dt)); const sp = len(v); if (sp > 2300) v = mul(v, 2300 / sp);
      p = add(p, mul(v, dt)); if (p[2] < 17 && t > 0.3) return 1e4;
    }
    return len(sub(hp, p));
  };
  Bot.prototype.planAerial = function (c, pred, S, before, save, popped) { // save: a keeper's - any touch that keeps it out will do
    const RLU = global.RLU; if (!RLU) return null;
    const choose = P.airSense && !save && !popped, off = c.onGround; let tried = -1, tries = 0, alt = null; // alt: the first meeting, kept while a better one (with a shot at goal in it) is looked for
    this.why = "no point"; // (the last reason for not going up, for physics/validate/chances.js)
    const passed = P.touch && this.passT != null && S && S.tick / 120 - this.passT < 1.8; // (the ball was played to him: it is his)
    if (choose && P.touch && !save && this.gaveT != null && S && S.tick / 120 - this.gaveT < P.thGive) { this.why = 'passed it'; return null; }
    if (choose && off && this.mateUp && !passed) { this.why = 'mate up'; return null; } // a teammate is already up for it: stay down, be ready for what comes of it
    for (const s of pred) {
      if (s.t < 0.25) continue;
      if (choose && off && s.t > P.airGoT) { return alt; } // seconds away yet: anything can happen to it - drive on, decide later
      if (choose && off && !passed && this.oppT != null && this.oppT < s.t - P.airContest && !(P.boxGo && this.sign * (this.sign * GOAL_Y - s.p[1]) < P.boxGo) && !(P.defGo && this.sign * s.p[1] + GOAL_Y < P.defGo && this.oppT > s.t - P.defLate)) { this.why = 'contested'; return alt; } // they are there first: don't fly at a ball that will be gone
      if (s.t > P.aerialMaxT || (before && s.t > before) || (alt && s.t > alt.t + P.spWait)) break;
      if (c.onGround && s.t > P.aerialTBase + s.p[2] * P.aerialTPerZ) continue;
      if (save && c.onGround && s.t > P.kAirMaxT) continue; // a keeper goes up late: in place, then straight up into it // too far off: drive closer first, then go up fast (meet it climbing, not floating down onto it)
      if (s.p[2] < (popped ? 150 : P.aerialMinZ) || s.p[2] > this.sk.maxAerialZ || Math.abs(s.p[0]) > 3950 || Math.abs(s.p[1]) > 5050) continue;
      const tgt = this.airTarget(c, s.p);
      if (!tgt.pass && this.sign * (tgt[1] - s.p[1]) <= 0) continue;
      const hp = airHitPoint(s.p, tgt, P.aerialAim);
      // off the ground: only roughly facing it (a take-off at an angle flies sideways); otherwise turn first
      if (c.onGround && c.u[2] > 0.9 && !save && !popped && dot(norm(flat(c.f)), norm(flat(sub(hp, c.p)))) < P.takeoffFacing) continue;
      let v = RLU.aerialViable(c, hp, s.t, c.boost);
      if (!v && choose && P.boxGo && this.sign * (this.sign * GOAL_Y - s.p[1]) < P.boxGo && len(needTo(c, hp, s.t)) < P.boxNeed) { const ve = arriveV(c, hp, s.t); v = { vEst: ve, vz: ve[2] }; } // in front of their goal the run-through below decides
      // coming in across the aim line, the car's own speed drags the ball off it: only go for ones it meets roughly along the aim
      if (!v && this.why === 'no point') this.why = 'not viable'; if (v) this.why = 'approach';
      if (v && P.aerialApproach < 180 && !save) { const t2 = this.airTarget(c, s.p, v.vEst), va = flat(v.vEst), da = flat(sub(t2, s.p)); if (len(va) > 300 && Math.acos(clamp(dot(norm(va), norm(da)), -1, 1)) * 57.3 > (P.wallAerial && c.onGround && c.u[2] < 0.7 ? P.wallApproach : P.aerialApproach)) continue; }
      if (v && !save && c.onGround && v.vz < P.aerialMinVz && (c.u[2] > 0.7 || !P.wallAerial)) { if (!this.aerLater) this.aerLater = { p: s.p, tgt, until: (S ? S.tick / 120 : 0) + 0.2 }; continue; } // it would arrive falling onto the ball: a later take-off meets it climbing
      if (v && choose) { // (a few candidates, a tenth of a second apart)
        if (s.t < tried + 0.1) continue; tried = s.t; this.why = 'rehearsal'; if (++tries > (P.shotPick ? 9 : 5)) return alt;
        if (this.rehearse(c, hp, s.t, off && s.p[2] > 450) > P.rehMiss) continue;
      }
      if (v) {
        if (!alt && !save && !popped && !passed && Math.random() >= this.sk.aerial) return null;
        const go = { arrive: (S ? S.tick / 120 : 0) + s.t, jumping: c.onGround, timer: 0, doubleJump: s.p[2] > 450, el: 0, ro: {}, save: !!save };
        if (!P.shotPick || save || !S || this.sign * (this.sign * GOAL_Y - s.p[1]) > P.spFrom || tgt.pass) {
          // a dribble needs a gentle meeting: with nobody near, the one within reach where car and ball travel most alike
          if (!P.drPick || save || !S || !off || this.sign * s.p[1] < P.rdvFrom || this.sign * (this.sign * GOAL_Y - s.p[1]) < P.spFrom) return alt || go;
          go.rel = len(sub(arriveV(c, hp, s.t), s.v)); go.t = s.t; if (!alt || go.rel < alt.rel - 150) alt = Object.assign(go, { t: alt ? alt.t : s.t });
          if (alt.rel < P.drGood || (this.oppT != null && this.oppT < s.t + 0.3)) return alt; continue;
        }
        go.shot = this.shotFrom(c, s); go.t = s.t; if (go.shot > P.spMin) return go; // there is a shot in it: go
        if (!alt) alt = go;
      }
    }
    return alt;
  };
  /** Where the car's origin should be at the touch: on the hit line, at the distance the two really touch the way the car is
   *  turned (known only close to the touch; the usual distance until then). */
  Bot.prototype.hitPoint = function (c, T, bp, tgt) {
    const hp = airHitPoint(bp, tgt, 1), d = norm(sub(bp, hp)); return sub(bp, mul(d, P.planHits && T < 0.5 ? touchDist(c, d) : P.aerialAim));
  };
  /**
   * In-flight aerial control (after the take-off): what acceleration is still needed to be at the hit point on time
   * (gravity included); the car can only push along its nose (boost, plus the air control help), so the nose turns to
   * that push when off course and boosts once lined up, and looks at the ball when on course - blended smoothly by how
   * much push is still needed. Boost is feathered: held while the push needed is more than a fraction of boost's.
   */
  const BOOST_A = 991.7;
  // the push still needed to be at point q in time t from where the car is (gravity included)
  /** The car's velocity when it gets to q in time t on a steady push. */
  const arriveV = (c, q, t) => { const n = needTo(c, q, t), v = add(c.v, add(mul(n, t), [0, 0, -G * t])), l = len(v); return l > 2300 ? mul(v, 2300 / l) : v; };
  const needTo = (c, q, t) => mul(sub(sub(q, add(c.p, mul(c.v, t))), [0, 0, -0.5 * G * t * t]), 2 / (t * t));
  /**
   * Where and when to hit it, decided together: for every moment the car can still make and every side of the ball, the hit
   * that would give (HIT_K, HIT_Z: see planHit) is played on - does it go in, else how well does it go where this touch
   * should send it. A side the car can only graze counts for little, so it takes the moment at which its own flight lines
   * up with the shot. Looked at 30 times a second; the choice of a moment ago is kept unless another is clearly better.
   */
  const DIRS = []; for (let i = 0; i < 90; i++) { const z = 1 - (2 * i + 1) / 90, r = Math.sqrt(1 - z * z), a = i * 2.39996; DIRS.push([Math.cos(a) * r, Math.sin(a) * r, z]); }
  /** The ball's velocity after a hit: contact direction d (car to ball), closing speed sp, al = how square it is. */
  const hitOut = (bv, d, sp, al) => { const h0 = norm([d[0], d[1], d[2] * 0.35]); return add(bv, add(mul(norm(sub(h0, mul(d, 0.35 * dot(h0, d)))), Math.min(sp, 4600) * (sp < 500 ? 0.65 : sp < 2300 ? 0.65 - (sp - 500) / 18000 : 0.55 - (sp - 2300) / 9200)), mul(d, 0.8 * sp * al))); };
  /** How well a ball at p flying at w is on its way into their goal: 0 (not) to 1 (well inside the posts, and quickly). */
  const onGoal = (p, w, sign) => {
    const wy = w[1] * sign, gd = GOAL_Y - sign * p[1]; if (wy <= 300 || gd >= 7000) return 0;
    const T = gd / wy, x = Math.abs(p[0] + w[0] * T); let z = p[2] + w[2] * T - 325 * T * T; if (z < 93) z = z > -900 ? 93 + (93 - z) * 0.4 : 9e3;
    let ox = clamp((830 - x) / 250, 0, 1);
    if (P.ogAng) { // the room for error, as an angle: how far inside each post it is flying, seen from the ball
      const a = Math.atan2(w[0], wy) * 57.3, l = Math.atan2(-820 - p[0], gd) * 57.3, h = Math.atan2(820 - p[0], gd) * 57.3; ox = clamp(Math.min(a - l, h - a) / P.ogAng, 0, 1);
    }
    return ox * clamp((600 - z) / 150, 0, 1) * clamp(1.5 - T / 1.8, 0, 1);
  };
  /** Going up now to meet the ball at s: the best shot at their goal there is from there (0: none). */
  Bot.prototype.shotFrom = function (c, s) {
    let best = 0;
    for (const d of DIRS) {
      const hp = sub(s.p, mul(d, 125)); if (len(needTo(c, hp, s.t)) > P.spCap) continue;
      const rel = sub(arriveV(c, hp, s.t), s.v), sp = len(rel), al = sp > 1 ? dot(rel, d) / sp : 0; if (al < P.apGraze || sp < 200) continue;
      const o = onGoal(s.p, hitOut(s.v, d, sp, al), this.sign) * Math.min(1, 0.4 + al * 0.7); if (o > best) best = o;
    }
    return best;
  };
  Bot.prototype.airPlan = function (S, pred, c, A) {
    const now = S.tick, W = A.ap;
    if (W && now - W.at < 4 && now >= W.at) return W;
    const left = W ? W.abs - now / 120 : 9;
    if (W && left < P.apLock) return left > -0.1 ? W : null; // too late to change its mind
    let best = null, t0 = null;
    for (let t = 0.1; t < 2.6; t += t < 0.6 ? 0.05 : 0.1) {
      if (t0 != null && t > t0 + P.apWin) break;
      const s = ballAt(S, pred, t); if (s.p[2] < 130) continue;
      const n0 = len(needTo(c, s.p, t)); if (n0 > P.flyCap + 600 / t / t) continue; // (a car's length either way)
      const gd = GOAL_Y - this.sign * s.p[1]; let tg = null, tn = null;
      for (let i = W ? -1 : 0; i < DIRS.length; i++) {
        const d = i < 0 ? W.d : DIRS[i], hp = sub(s.p, mul(d, t < 0.5 ? touchDist(c, d) : 135)), need = needTo(c, hp, t), n = len(need);
        if (n > P.flyCap && n * t * t > 2 * P.apNear) continue; // (a last bit off course is no reason to give it up)
        const va = arriveV(c, hp, t), rel = sub(va, s.v), sp = len(rel), al = sp > 1 ? dot(rel, d) / sp : 0;
        if (al < P.apGraze || sp < 200) continue; // it would not come to this side of the ball, or only brush it
        if (t0 == null) t0 = t;
        // (the game's own hit: the solid contact along d, plus the extra push - flattened, less along the nose, weaker the faster)
        const w = hitOut(s.v, d, sp, al);
        let r = 0, on = 0; const wy = w[1] * this.sign;
        if (wy > 300 && gd < 7000) { // on its way to their goal: inside the posts and under the bar? (one bounce is fine)
          on = onGoal(s.p, w, this.sign); r += on * P.apGoal;
        }
        if (!tg) { tg = this.airTarget(c, s.p, c.v); tn = norm(sub(tg, s.p)); }
        if (A.setup && on < 0.3) { // the ball where the car can go with it: ahead, a little faster than the car, and up
          const f = sub(w, add(va, [0, 0, 250])), m = Math.hypot(f[0], f[1], f[2] * 0.7);
          r += P.drFollow * clamp(1 - m / 1500, 0, 1) + clamp(wy / 1500, -0.5, 1) * 0.5;
        }
        r += dot(norm(w), tn) * (A.setup ? 0.2 : P.apAim) + Math.min(1, len(w) / 3000) * 0.3 - (t - t0) * P.apTime - Math.min(1, n / P.flyCap) * 0.25 + al * 0.3 - (wy < -300 ? 1 : 0);
        if (i < 0) r += P.apKeep; else if (W && Math.abs(t - left) < 0.06 && dot(d, W.d) > 0.9) r += P.apKeep * 0.5;
        if (!best || r > best.r) best = { r, d, abs: now / 120 + t, n, at: now, on, w };
      }
    }
    return (A.ap = best);
  };
  Bot.prototype.flyTo = function (S, pred, c, A, out, dt) {
    const now = S.tick / 120;
    // re-planned every tick: the earliest point on the ball's path the car can still make with the push it has
    // (boost along the nose, a margin kept back), so it never chases a meeting it has already lost
    let best = null, bestN = Infinity;
    // an aerial meant to start an air dribble: arrive gently at the carry spot just under the ball, not at a strike point
    const toGoalD = len(flat(sub([0, this.sign * GOAL_Y, 0], S.ball.p))), soft = A.dribble && !A.setup && !A.finish && toGoalD > P.carryNotShot;
    const cap = soft ? P.flySoftCap : P.flyCap;
    if (A.ap && A.hp) best = { q: { t: Math.max(0.02, A.arrive - now), p: ballAt(S, pred, A.arrive - now).p }, hp: A.hp, n: A.ap.n };
    else for (const q of pred) {
      if (q.t < P.flyMinT) continue; if (q.t > 3) break;
      if (A.save && P.airSave) { // a save: into its way before the line, wherever that asks least
        if (best && this.sign * q.p[1] + GOAL_Y < 20) break;
        const hs = sub(q.p, mul(norm([-Math.sign(q.p[0]) * 0.15, this.sign, 0.35]), 105)), ns = len(needTo(c, hs, q.t));
        if (ns < bestN) { bestN = ns; best = { q, hp: hs, n: ns }; } if (ns < P.flyCap * 0.7) break; continue;
      }
      if (soft) {
        const h = norm(flat(sub([0, this.sign * GOAL_Y, 0], q.p))), hs = sub(sub(q.p, mul(h, P.softBack)), [0, 0, P.softBelow]), ns = len(needTo(c, hs, q.t));
        if (ns < cap) { best = { q, hp: hs, n: ns }; break; }
        if (ns < bestN) { bestN = ns; best = { q, hp: hs, n: ns }; }
        continue;
      }
      // while still far off it aims further back along the shot line, closing onto the hit point - so it arrives
      // travelling along the line it wants the ball to take, not across it
      const hq = airHitPoint(q.p, pushTarget(q.p, q.v, this.airTarget(c, q.p, c.v), arriveV(c, q.p, q.t), this.sign, A), P.aerialAim + Math.min(P.flyLeadMax, P.flyLead * Math.max(0, q.t - P.strikeT))), nq = len(needTo(c, hq, q.t));
      if (nq < cap) { best = { q, hp: hq, n: nq }; break; }
      if (nq < bestN) { bestN = nq; best = { q, hp: hq, n: nq }; }
    }
    // to catch it: close in briskly from afar and gently near it, never faster than that - a car in the air can only slow
    // down by turning right round. Car and ball fall alike, so between them only the push counts
    A.rdv = null;
    if (soft && P.rdv && S.ball.p[2] > 150 && this.sign * S.ball.p[1] > P.rdvFrom) {
      const h = norm(flat(sub([0, this.sign * GOAL_Y, 0], S.ball.p))), e = sub(sub(sub(S.ball.p, mul(h, P.softBack + 15)), [0, 0, P.softBelow + 10]), c.p), d = len(e), ev = sub(S.ball.v, c.v);
      let up = 0; for (const q of pred) { if (q.p[2] < 220 || q.t > 2.5 || len(sub(q.v, add(S.ball.v, [0, 0, -G * q.t]))) > 250) break; up = q.t; } // how long it stays up, undisturbed
      const vd = Math.max(clamp(P.rdvNear + d * P.rdvK, 0, P.rdvFast), up > 0.15 ? d / (up * 0.9) : 9e3);
      if (vd < P.rdvMax && !(this.oppT != null && this.oppT < d / vd + P.drFree)) { // (only with the time for it: nobody of theirs there first)
        const a = mul(add(mul(norm(e), vd), ev), P.rdvGain), n = len(a), t = clamp(d / Math.max(150, vd), 0.05, 2.5), bz = ballAt(S, pred, t);
        A.rdv = a; A.arrive = now + t; A.hp = sub(bz.p, sub(sub(S.ball.p, e), c.p)); A.tRem = t; A.needN = Math.min(n, 1200);
        const r = global.RLU.reorient(c, global.RLU.lookAt(n > 150 ? mul(a, 1 / n) : norm(sub(S.ball.p, c.p)), [0, 0, 1]), A.fro || (A.fro = {}), dt), al = dot(c.f, mul(a, 1 / Math.max(1, n)));
        out.pitch = r.pitch; out.yaw = r.yaw; out.roll = r.roll; out.throttle = 1;
        A.feather = (A.feather || 0) + (n * Math.max(0, al)) / BOOST_A * dt; out.boost = c.boost > 0 && al > P.flyAlign && (n > P.flyHold || A.feather >= dt); if (out.boost && n <= P.flyHold) A.feather -= dt;
        return { T: t, hp: A.hp, s: { t, p: bz.p } };
      }
    }
    if (!best) return;
    A.needN = best.n;
    const T = best.q.t, hp = best.hp; A.arrive = now + T; A.hp = hp; A.tRem = T;
    const need = needTo(c, hp, T), nA = len(need), dA = nA > 1 ? mul(need, 1 / nA) : norm(sub(best.q.p, c.p)), dT = norm(sub(best.q.p, c.p));
    const w = clamp((nA - P.flyCalm) / P.flySpan, 0, 1); // 0: on course (look at the ball), 1: needs the full push
    const f = norm(add(mul(dA, w), mul(dT, 1 - w)));
    const r = global.RLU.reorient(c, global.RLU.lookAt(f, A.save || A.dribble ? [0, 0, 1] : this.rollUp(A, c, f, [0, 0, 1], A.tRem == null ? 0 : A.tRem, dt)), A.fro || (A.fro = {}), dt);
    out.pitch = r.pitch; out.yaw = r.yaw; out.roll = r.roll;
    // air roll: on course with time to spare, a steady directional roll around the nose (it doesn't move the aim) -
    // each aerial picks its way round, like a player's habit - and upright again before the strike
    if (P.airRoll > 0) {
      if (A.rollDir == null) A.rollDir = Math.random() < P.airRollShare ? (Math.random() < 0.5 ? 1 : -1) * (0.6 + 0.4 * Math.random()) : 0;
      if (A.rollDir && w < P.airRollCalm && T > P.strikeT + P.airRollEnd) out.roll = A.rollDir * P.airRoll;
    }
    const al = dot(c.f, dA);
    A.feather = (A.feather || 0) + (nA * Math.max(0, al)) / BOOST_A * dt; // boost pulses that add up to the push needed
    out.boost = c.boost > 0 && al > P.flyAlign && (nA > P.flyHold || A.feather >= dt);
    if (out.boost && nA <= P.flyHold) A.feather -= dt;
    out.throttle = 1;
    return { T, hp, s: best.q };
  };
  /** A strike from right under the ball (the end of an air dribble): too close for the take-off planner, so the
   *  touch is timed from the gap and the closing speed, and the strike phase of aerial() lines the nose up. */
  Bot.prototype.closeStrike = function (S, c) {
    const toB = sub(S.ball.p, c.p), d = len(toB); if (d > 700 || c.boost < 5) return null;
    const vr = Math.max(350, dot(sub(c.v, S.ball.v), norm(toB)) + 500); // it boosts into it
    return { arrive: S.tick / 120 + clamp((d - 120) / vr, 0.12, 0.45), jumping: false, timer: 0, doubleJump: false, el: 0, ro: {}, save: false };
  };
  Bot.prototype.startAerial = function () {};
  Bot.prototype.aerial = function (S, pred, c, out, dt) {
    const A = this.aer, now = S.tick / 120; A.el += dt;
    let T = A.arrive - now;
    const strikes = P.airPlan && !A.save && !c.onGround && A.el > P.flyAfter && !(A.dribble && !A.setup && !A.finish && len(flat(sub([0, this.sign * GOAL_Y, 0], S.ball.p))) > P.carryNotShot);
    const plan = strikes ? this.airPlan(S, pred, c, A) : (A.ap = null); if (plan) { A.arrive = plan.abs; T = A.arrive - now; }
    // where the ball will be at the planned moment (the prediction is refreshed all the time)
    const s = P.exactBall ? ballAt(S, pred, T) : pred.reduce((b, q) => (q.t <= T + 1e-3 ? q : b), pred[0]);
    // just touched it, still up with boost and the ball close: carry it (an air dribble) instead of a new aerial
    const toGoalD = len(flat(sub([0, this.sign * GOAL_Y, 0], S.ball.p)));
    if (A.dribble == null) A.dribble = !A.save && this.sign * S.ball.p[1] > -P.ownThird && !(P.carryCross && this.sign * S.ball.p[1] > GOAL_Y - P.crossFrom && Math.abs(S.ball.p[0]) > P.crossWide) && Math.random() < odds(P.carryShare, this.sk.q.adr) && this.sk.s > P.carrySkill; // (never mid-save)
    if (A.st == null) A.st = S.tick;
    // meeting it much too fast to catch: the first touch sets the dribble up instead - sends the ball on ahead, at a speed
    // and height the car can follow (airPlan picks the contact for that)
    if (P.drMaxRel && A.dribble && !A.rdv && !A.finish && !c.onGround && T > 0.05 && T < 0.7 && !(c.hitTick >= A.st)) {
      if (len(sub(arriveV(c, s.p, T), s.v)) > P.drMaxRel) { if (P.drSetup && c.boost > P.drBoost) A.setup = true; else if (P.drStrike) A.dribble = false; }
    }
    const touched = c.hitTick >= 0 && c.hitTick >= A.st; // the first touch of this aerial made: an air dribble starts from it
    const caught = len(sub(S.ball.p, c.p)) < P.carryCatch; // or right under it already: catch it on the roof
    if (P.airCarry && A.dribble && (touched || caught) && !c.onGround && c.boost > P.carryBoost && toGoalD > P.carryNotShot && len(sub(S.ball.p, c.p)) < P.carryStart && S.ball.p[2] > c.p[2] + 40) {
      this.aer = null; this.carry = { t: 0 }; return this.airCarry(S, c, out, dt, pred);
    }
    if (this.mind && !A.save && !c.onGround && hasFlip(c) && A.el > 0.12 && len(sub(S.ball.p, c.p)) < P.mindNear && this.takeFlip(S, c, toGoalD, dt, out)) return out; // (still the flip of the jump in hand, and the ball near)
    if (P.flipReset && this.gotReset && !A.save && this.flipShot(S, c, toGoalD, out)) return out; // a flip won back: use it in the finish
    if (T < -0.15 || (c.onGround && A.el > 0.4)) {
      // a touch made (or missed) and still up with boost: look for the next one (the start of an air dribble)
      const next = !c.onGround && c.boost > 20 && c.v[2] > -150 && A.el < 2.5 ? this.planAerial(c, pred, S) : null;
      if (next && next.arrive - now < 0.9) { next.jumping = false; this.aer = next; return this.aerial(S, pred, c, out, dt); }
      this.aer = null; return out;
    }
    // in the air: keep looking for an earlier meeting point (go for the ball, don't wait for it to come down)
    if (!plan && !c.onGround && A.el > 0.35 && T > 0.4 && (A.rp = (A.rp || 0) + dt) > P.aerialReplan) {
      A.rp = 0; const e = this.planAerial(c, pred, S, T - 0.15);
      if (e) { e.jumping = false; e.el = A.el; e.ro = A.ro; this.aer = e; return this.aerial(S, pred, c, out, 0); }
    }
    const tgt = this.airTarget(c, s.p, c.v), hp = plan ? sub(s.p, mul(plan.d, touchDist(c, plan.d))) : this.hitPoint(c, T, s.p, pushTarget(s.p, s.v, tgt, T > 0.05 ? arriveV(c, s.p, T) : c.v, this.sign, A)); A.hp = hp; A.tRem = T;
    const o = global.RLU.aerialStep(c, A, hp, Math.max(T, 0.02), dt, [0, 0, 1]);
    Object.assign(out, o);
    const second = P.cleanDouble && o.jump && A.timer > 0.2; // the second jump: the stick stays centred, or it would be a flip
    const softFly = P.airSense && A.dribble && !A.setup && !A.finish && toGoalD > P.carryNotShot;
    if (P.newFly && !c.onGround && !second && A.el > P.flyAfter && T > (softFly ? 0.02 : P.strikeT)) this.flyTo(S, pred, c, A, out, dt);
    // lost it (what is still needed is far beyond what the car has): let it go, land and get back into the play
    if (P.airSense && !c.onGround && !A.save && A.el > 0.4 && len(sub(S.ball.p, c.p)) > 450) { A.lost = (A.needN || 0) > P.flyGiveUp ? (A.lost || 0) + dt : 0; if (A.lost > 0.12) { this.aer = null; return out; } }
    // in flight (after the take-off): the nose looks partway from where it must push toward the ball itself, the way
    // a player keeps the ball in front of them - the air control help makes up the push that costs
    if (P.lookBlend > 0 && !c.onGround && A.el > 0.25 && T > P.strikeT && T < 2.5) {
      const Tq = Math.max(T, 0.1), need = mul(sub(sub(hp, add(c.p, mul(c.v, Tq))), [0, 0, -0.5 * G * Tq * Tq]), 2 / (Tq * Tq));
      const dA = len(need) > 1 ? norm(need) : norm(sub(hp, c.p)), dT = norm(sub(hp, c.p));
      const f = norm(add(mul(dA, 1 - P.lookBlend), mul(dT, P.lookBlend)));
      const r = global.RLU.reorient(c, global.RLU.lookAt(f, [0, 0, 1]), A.lro || (A.lro = {}), dt);
      out.pitch = r.pitch; out.yaw = r.yaw; out.roll = r.roll;
      out.boost = c.boost > 0 && len(need) > 250 && dot(c.f, dA) > 0.5;
    }
    // the strike: in the last moment, the nose along the line the ball should take (through it, toward the target),
    // boosting through it - a clean, nose-first hit instead of whatever part of the car arrives first; with the flip
    // still there and the ball right in front, a flip into it for power
    const toB = sub(s.p, c.p), dB = len(toB);
    const softTouch = A.dribble && !A.setup && !A.finish && toGoalD > P.carryNotShot; // the first touch of an air dribble: a soft one under it, not a strike
    if (P.airStrike && !softTouch && T < P.strikeT && dB < P.strikeDist) {
      const d = plan ? plan.d : norm(sub(pushTarget(S.ball.p, S.ball.v, tgt, c.v, this.sign), S.ball.p)), r = global.RLU.reorient(c, global.RLU.lookAt(d, [0, 0, 1]), A.sro || (A.sro = {}), dt);
      out.pitch = r.pitch; out.yaw = r.yaw; out.roll = r.roll;
      out.boost = c.boost > 0 && dot(c.f, norm(toB)) > 0.6;
      if (P.airFlip && c.hasJumped && !c.hasDoubleJumped && !c.hasFlipped && dB < P.flipDist && dot(c.f, norm(toB)) > 0.75 && !A.save) {
        const l = norm(toB); this.startSeq('airflip', { fx: clamp(dot(l, c.f) * 1.4, -1, 1), rx: clamp(dot(l, c.r) * 1.4, -1, 1) }); this.aer = null;
      }
    }
    if (second) { out.jump = true; out.pitch = 0; out.yaw = 0; out.roll = 0; }
    return out;
  };

  Bot.prototype.position = function (S, pred, c, role, out) {
    const own = [0, -this.sign * GOAL_Y, 0]; let ball = S.ball.p, soon = false;
    // the last man goes by where the ball is about to be, not where it is: on its way home, so is he
    if (P.backLook && role === 'back' && !S.kickoffPhase) { const q = ballAt(S, pred, P.backLook).p; if (this.sign * (ball[1] - q[1]) > 500) { ball = [q[0], Math.max(-GOAL_Y, Math.min(GOAL_Y, q[1])), q[2]]; soon = true; } }
    // the support player goes up for a high ball in front of it (the follow-up), when it has the boost for it
    if (role === 'support' && c.onGround && c.boost > P.supportAerialBoost && ball[2] > P.supportAerialZ && this.sk.q.aer > 0.45 && this.sign * (ball[1] - c.p[1]) > 300) {
      const a = this.planAerial(c, pred, S);
      if (a) { this.aer = a; return this.aerial(S, pred, c, out, 1 / 120); }
    }
    // on a wall with the ball up in the air nearby: go for it off the wall (the second man's challenge)
    if (P.wallAerial && c.onGround && c.u[2] < 0.7 && c.p[2] > 150 && c.boost > 20 && ball[2] > 300 && len(sub(ball, c.p)) < P.wallAerialDist && !this.defending) {
      this.wallTry = ((this.wallTry || 0) + 1) % 4;
      if (this.wallTry === 0) { const a = this.planAerial(c, pred, S); if (a) { this.aer = a; return this.aerial(S, pred, c, out, 1 / 120); } }
    }
    let tgt, speed, box = false;
    if (role === 'support') {
      // second man: behind the ball toward our goal, out to the side the ball isn't, ready for the next touch
      // the open side, with hysteresis (it doesn't flip every time the ball crosses the middle)
      if (!this.supSide || ball[0] * this.supSide > 900) this.supSide = ball[0] > 0 ? -1 : 1;
      const side = this.supSide;
      const upS = this.sk.up * P.upSup; // finishers wait closer to the play, anchors further back
      tgt = [clamp(ball[0] * 0.3 + side * P.supportSide, -3600, 3600), clamp(ball[1] - this.sign * (P.supportBack - upS), -4600, 4600), 0];
      // the ball deep in their end: wait at the top of the box on the far side for the centre (or the rebound)
      if (P.supportOff && this.sign * (this.sign * GOAL_Y - ball[1]) < P.centreY + 600 && Math.abs(ball[0]) > 600) tgt = [-Math.sign(ball[0]) * P.supportOffX, this.sign * (GOAL_Y - P.supportOffY), 0];
      // our attack: come up into the space in front of their goal, on the far side of the middle, a run's length behind where
      // the ball will drop - close enough to meet a ball across, not so close that it goes over
      const stay = P.boxStay && this.sign * ball[1] > P.boxStay && S.cars.filter((q) => q.team === this.team && !q.demoed).length > 2; // deep in their end with a third man behind: stay up for the second ball
      if (P.boxRun && (!this.defending || stay) && this.sign * ball[1] > P.boxFrom && !S.kickoffPhase) {
        const gd = this.sign * GOAL_Y - ball[1]; const back = Math.max(P.boxOut, Math.abs(gd) + P.boxBehind) - upS * 0.8;
        tgt = [clamp(-Math.sign(ball[0] || 1) * P.boxSide * Math.min(1, Math.abs(ball[0]) / 1200), -1500, 1500), this.sign * (GOAL_Y - Math.min(back, 6000)), 0]; box = true;
      }
      if (this.defending && !box) tgt = [-Math.sign(ball[0] || 1) * 1100, own[1] + this.sign * P.supportDeep, 0]; // drop to the far post side, deep
      speed = P.supportSpeed;
    } else {
      // last man: shadows the play from behind - goal-side of the ball, a set distance back, following it across
      // (never parked: it moves with the ball like a real last man)
      const n = S.cars.filter((q) => q.team === this.team).length, back = (n >= 3 ? P.lastBack3 : n === 2 ? P.lastBack2 : P.lastBack1) - this.sk.up * P.upBack;
      const by = clamp(ball[1] - this.sign * back, -GOAL_Y + 500, GOAL_Y - 500);
      const yy = this.sign > 0 ? Math.max(by, -GOAL_Y + 500) : Math.min(by, GOAL_Y - 500);
      tgt = [clamp(ball[0] * 0.55, -2600, 2600), yy, 0];
      if (this.defending || this.sign * (ball[1] - own[1]) < P.dangerDist) tgt = [clamp(ball[0] * P.kMidX, -650, 650), own[1] + this.sign * P.keeperDepth, 0]; // they have it (or it's in our end): in the goal
      if (this.sign * (yy - own[1]) < 900) tgt[0] = clamp(ball[0] * 0.3, -700, 700); // deep: stay in front of the goal
      if (P.rtBack && this.rush) tgt = [clamp(ball[0] * 0.2, -500, 500), own[1] + this.sign * P.keeperDepth, 0];
      speed = this.rush || this.sign * (ball[1] - c.p[1]) < 0 ? MAXV : P.backSpeed; // caught ahead of the ball: hurry back
    }
    // the spot moves smoothly (players drive rotation paths, they don't chase a jumping point)
    if (this.posT && this.posRole === role) { const k = Math.min(1, P.posSmooth / 120); this.posT = [this.posT[0] + (tgt[0] - this.posT[0]) * k, this.posT[1] + (tgt[1] - this.posT[1]) * k, 0]; tgt = this.posT; }
    else { this.posT = tgt.slice(); this.posRole = role; }
    // rotating: collect boost on the way (big pads when low), keep what you have for the play
    // ... but not with the goal to mind: the last man stays in it (and the second man takes no big detour) while they
    // have the ball or it is in our end
    const danger = this.defending || this.sign * (ball[1] - own[1]) < P.dangerDist;
    const noPads = (this.rush && role !== 'support' && P.rtBack) || (P.guardGoal && (danger || soon) && role !== 'support'), noBig = noPads || P.guardGoal && (danger || soon) && (role !== 'support' || P.guardGoal > 1);
    let pad = noPads ? null : this.padOnWay(c, S, tgt, box ? P.boxPad : P.padNeedPos);
    // rotating back: swing through a big pad on our side (the back-corner / side boost) when under ~70, as players do
    if (!noBig && !(box && c.boost > P.boxBoost) && c.boost < P.bigPadNeed && this.sign * (c.p[1] - ball[1]) > -P.bigPadBehind) {
      let bb = null, bd = 1e9;
      for (const pd of S.pads || []) {
        if (!pd.big || (!pd.active && pd.cooldown > 1.2)) continue;
        if (this.sign * (pd.p[1] - ball[1]) > 0) continue; // only boost behind the play
        const a = len(flat(sub(pd.p, c.p))), detour = a + len(flat(sub(tgt, pd.p))) - len(flat(sub(tgt, c.p)));
        if (detour < P.bigPadDetour && a < bd) { bd = a; bb = pd; }
      }
      if (bb) pad = bb;
    }
    const d = len(flat(sub(tgt, c.p)));
    if (pad) { this.dbg = 'pad'; this.driveTo(c, pad.p, MAXV, out, c.boost < P.padBoostKeep); if (len(flat(sub(pad.p, c.p))) > P.padFlip) this.speedFlip(c, pad.p, out); return out; }
    // near the spot: roll slowly, nose toward the ball, ready to go (never orbit the point inside the turning circle)
    if (d < P.parkDist / clamp(this.sk.q.spe, 1, 2)) {
      this.dbg = 'park';
      const toBall = sub(ball, c.p), ang = Math.atan2(dot(toBall, c.r), dot(toBall, c.f)), fs = dot(c.v, c.f);
      out.steer = clamp(ang * 2.5, -1, 1);
      out.throttle = Math.abs(ang) > 1.2 ? (fs > 600 ? -0.3 : 0.7) : fs < P.parkSpeed - 400 ? 0.6 : fs > P.parkSpeed ? -0.4 : 0.1;
      return out;
    }
    // rotating at pace: players hold 1800-2300 by feathering boost (replays: 36% of the time above 1800 uu/s), keeping a
    // reserve for the play; a flip for speed when not boosting
    this.dbg = d > P.rotFullSpeedDist ? 'rot-far' : 'rot-near';
    const zip = clamp(this.sk.q.spe, 1, 1.6); // a speedster is always on the move, and burns the boost for it
    const home = P.homeBrake > 0 && Math.abs(tgt[1] - own[1]) < 700 ? Math.sqrt(2 * P.homeBrake * Math.max(0, d - 60)) + 250 : MAXV; // (home into the goal, not through it into the net)
    this.driveTo(c, tgt, Math.min(home, d > P.rotFullSpeedDist ? MAXV : Math.max(speed, P.parkSpeed) * zip), out, c.boost < P.rotNoBoostLevel / (zip * zip) || (d < P.rotNoBoostDist / zip && c.boost < 60 / zip));
    if (home > 2200 || d > P.rotFlip) this.speedFlip(c, tgt, out);
    return out;
  };

  // ---------- the team ----------
  /** Roles: whoever reaches the ball first from the right side attacks; then support; the rest last back. */
  /** The roles, with the ceiling shot in mind: the shooter's team leaves it to him, the defence mostly waits in goal for it. */
  function teamRoles(S, pred, bots, team, kickoff) {
    const roles = rolesOf(S, pred, bots, team, kickoff), up = kickoff ? null : bots.find((b) => b.ceil && (b.team === team || !b.ceil.tap)); if (!up) return roles;
    if (up.ceil.tap) return roles;
    if (up.team === team) { for (const [b, q] of roles) if (b !== up && q === 'attack') roles.set(b, 'support'); roles.set(up, 'attack'); }
    else for (const [b, q] of roles) { if (b.ceilSeen !== up.ceil.t0) { b.ceilSeen = up.ceil.t0; b.ceilWait = Math.random() < P.ceilHold; } if (q === 'attack' && b.ceilWait) { roles.set(b, 'back'); if (b.aer && !b.aer.save) b.aer = null; } }
    return roles;
  }
  function rolesOf(S, pred, bots, team, kickoff) {
    const mine = bots.filter((b) => b.team === team && !S.cars[b.i].demoed);
    const roles = new Map();
    if (kickoff) {
      // the car nearest the ball takes the kickoff (left goes on a tie), the others hang back
      const sorted = mine.slice().sort((a, b) => len(sub(S.cars[a.i].p, S.ball.p)) - len(sub(S.cars[b.i].p, S.ball.p)) || S.cars[a.i].p[0] * a.sign - S.cars[b.i].p[0] * b.sign);
      sorted.forEach((b, k) => roles.set(b, k === 0 ? 'kickoff' : k === 1 ? 'support' : 'back'));
      return roles;
    }
    const score = (b) => {
      const c = S.cars[b.i], r = b.reach(c, pred, 600);
      let t = r ? r.t : 9;
      if (P.airRoles && c.boost > 15) { const f = b.airReach(c, pred); if (f != null && f < t) t = f; }
      let wrongSide = b.sign * (c.p[1] - S.ball.p[1]) > 300 ? P.wrongSide : 0; // ahead of the ball: it has to come round
      // ... or it would meet the ball driving back toward its own half (a ball coming out off their back wall): it could
      // only knock it back - the teammate coming in behind it gets the shot
      if (!wrongSide && P.wrongInt && r && b.sign * (c.p[1] - r.s.p[1]) > P.wrongIntD) wrongSide = P.wrongSide * P.wrongInt;
      b.myT = t;
      const dry = r && r.s.p[2] > 300 && c.boost < 25 ? P.dryPen * (1 - c.boost / 25) : 0; // a high ball is for the player who has the boost to go up for it
      const now = S.tick / 120, gave = P.touch && b.gaveT != null && now - b.gaveT < P.thGive ? 1.6 : 0, got = P.touch && b.passT != null && now - b.passT < P.thGive + 0.6 ? 0.8 : 0; // give and go: the pass is his teammate's
      return t * (1 - 0.05 * clamp(b.sk.q.spe - 1, 0, 1.6)) + wrongSide + dry + gave - got - P.upBias * b.sk.up; // the finisher steps up to it, the anchor leaves it to him when it is close
    };
    // a shot on our goal: the defender who can get onto its path first goes for the save (before anything else)
    const s0 = mine[0] && mine[0].sign, inIdx = pred.findIndex((q) => -s0 * q.p[1] > 5050 && Math.abs(q.p[0]) < 950 && q.p[2] < 700);
    if (inIdx >= 0) {
      const path = pred.slice(0, inIdx + 1);
      const saveScore = (b) => { const r = b.reach(S.cars[b.i], path, 700); return r ? r.t : 9; };
      let keeper = mine.slice().sort((a, b) => saveScore(a) - saveScore(b))[0];
      if (keeper && saveScore(keeper) >= 9) {
        // nobody can drive onto it in time: the one closest to its path still goes (a dive, or a block on the line)
        const pathD = (b) => Math.min(...path.map((q) => len(flat(sub(q.p, S.cars[b.i].p)))));
        const near = mine.slice().sort((a, b) => pathD(a) - pathD(b))[0];
        keeper = near && (pathD(near) < 1500 || P.alwaysKeeper) ? near : null;
      }
      if (keeper) {
        roles.set(keeper, 'save'); keeper.savePath = path;
        const rest = mine.filter((b) => b !== keeper).sort((a, b) => score(a) - score(b));
        // whoever goes out to it, somebody covers the line behind him: the teammate who can be there in time with the most to spare
        if (P.guard & 2 && rest.length) {
          let gd = null; for (const b of rest) { const c = S.cars[b.i]; if (!c.onGround || b.aer || b.carry || b.ceil) continue; const L = b.lineSpot(c, path); if (L && L.left > 0 && (!gd || L.left > gd.left)) gd = { b, left: L.left }; }
          if (gd) { gd.b.savePath = path; rest.splice(rest.indexOf(gd.b), 1); roles.set(gd.b, 'guard'); }
        }
        rest.forEach((b, k) => roles.set(b, k === 0 ? 'attack' : 'support'));
        return roles;
      }
    }
    const sorted = mine.slice().sort((a, b) => score(a) - score(b));
    // possession: the other team gets there first -> we defend (the last man drops into the goal, the support drops deep)
    const theirs = bots.filter((b) => b.team !== team && !S.cars[b.i].demoed);
    const ourBest = sorted.length ? score(sorted[0]) : 9, theirBest = theirs.length ? Math.min(...theirs.map((b) => { const r = b.reach(S.cars[b.i], pred, 600); return r ? r.t : 9; })) : 9;
    mine.forEach((b) => { b.defending = theirBest + P.possessionMargin < ourBest; b.oppT = theirBest; b.mateUp = mine.some((m) => m !== b && (P.mateFree ? m.stillOn(S) : m.aer || m.carry)); });
    // the last man is the one nearest our goal of those not going for the ball, not the slowest to it (a player keeps the job
    // until the other is clearly deeper, so they don't swap back and forth)
    mine.forEach((b) => { b.held = false; });
    // the ball on its way to our end (or theirs to play) and nobody in front of the goal: that comes before boost and position
    const sg0 = mine[0] ? mine[0].sign : 1, bq = ballAt(S, pred, 0.8).p, danger = sg0 * bq[1] < P.rtBall && (sg0 * (bq[1] - S.ball.p[1]) < -250 || (mine[0] && mine[0].defending));
    const inGoal = (b) => { const c = S.cars[b.i], dep = GOAL_Y + sg0 * c.p[1]; return dep > -150 && dep < P.rtIn && Math.abs(c.p[0]) < 1700 && c.p[2] < 300; };
    const nobody = danger && !mine.some(inGoal); mine.forEach((b) => { b.rush = nobody; });
    if (P.lmHold && sorted.length > 2) {
      // the only one behind the ball does not step out to it unless he is clearly there first: a teammate goes, he holds
      const f = sorted[0], sg = f.sign, by = sg * S.ball.p[1], deep = (b) => sg * S.cars[b.i].p[1], up = sorted.slice(1).every((b) => deep(b) > by - P.lmBehind);
      const go = f.myT + P.lmHold < theirBest || by < -P.lmHome || f.aer || f.carry || f.seq;
      f.held = up && !go; if (f.held) { sorted.shift(); sorted.splice(1, 0, f); if (deep(sorted[2]) < deep(f)) sorted.push(sorted.splice(1, 1)[0]); }
    }
    if (P.lastMan && sorted.length > 2) {
      const depth = (b) => b.sign * S.cars[b.i].p[1] - (b.wasBack ? P.lastManKeep : 0) + P.upDeep * b.sk.up;
      if (depth(sorted[1]) < depth(sorted[2])) sorted.push(sorted.splice(1, 1)[0]);
    }
    sorted.forEach((b, k) => { b.wasBack = k === 2; roles.set(b, k === 0 ? 'attack' : k === 1 && sorted.length > 2 ? 'support' : 'back'); });
    if (sorted.length === 2) roles.set(sorted[1], 'back');
    if (P.passRun && sorted.length > 1) { const a = sorted[0], L = a.lastPl, now = S.tick / 120; if (L && L.tg && now - L.at < 0.4 && now >= L.at) { const m = bots.find((q) => q.i === L.j); if (m && m !== a && !(sorted.length > 2 && roles.get(m) === 'back' && sorted.length > 2 && m.sign * S.ball.p[1] < 0)) m.runTo = { tg: L.tg, until: now + 0.25, tb: L.tb + Math.max(0.1, (a.myT || 0.5)) }; } }
    return roles;
  }

  /**
   * Air control help: during a bot's own aerial (and its air dribble carry) a strong extra push (P.assistAcc, scaled down for
   * lower-rated players) steers the car toward where it meets the ball. Players this good make those tiny
   * corrections with air roll and feathered boost; the bots' controller is coarser, so this stands in for it. Applied
   * between the bots' inputs and the physics step (physpitch and the validation scripts).
   */
  // saves are exempt from the own-goal guard: mark the time spent in a save (and in attack() when it is saving)
  { const sv0 = Bot.prototype.save; Bot.prototype.save = function () { const was = this.saving; this.saving = true; try { return sv0.apply(this, arguments); } finally { this.saving = was; } };
    const s2 = Bot.prototype.save2; if (s2) Bot.prototype.save2 = function () { const was = this.saving; this.saving = true; try { return s2.apply(this, arguments); } finally { this.saving = was; } };
    const at0 = Bot.prototype.attack; Bot.prototype.attack = function () { const was = this.saving; this.saving = !!arguments[4]; try { return at0.apply(this, arguments); } finally { this.saving = was; } }; }
  // remember each tick's inputs (the air control help only pushes while the car is boosting)
  { const think0 = Bot.prototype.think; Bot.prototype.think = function () { const o = think0.apply(this, arguments); this.lastOut = o; return o; }; }
  /** The ball's path for this tick: simulated 10 times a second (the costly part) and re-timed in between - and at once
   *  after a touch, so nobody plays for a ball that has just gone elsewhere. M: any object kept for the match. */
  function readPath(phys, S, M, hold) {
    // hold (scenes made ahead, js/rewatch.js): a ball nobody has touched stays on the path worked out for it, so that one is kept
    // for up to `hold` ticks as long as the ball is where it should be
    if (hold && M.raw && M.n + 1 - M.at < hold && M.n + 1 - M.at >= 12 && S.cars.every((c) => c.hitTick <= M.hits)) { const k = (M.n + 1 - M.at) / 3 - 1, i = Math.floor(k), a = M.raw[i], b = M.raw[i + 1], w = k - i, p = S.ball.p; if (a && b && Math.abs(a.p[0] + (b.p[0] - a.p[0]) * w - p[0]) + Math.abs(a.p[1] + (b.p[1] - a.p[1]) * w - p[1]) + Math.abs(a.p[2] + (b.p[2] - a.p[2]) * w - p[2]) < 9) { const n = ++M.n, age = (n - M.at) / 120; return M.raw.filter((q) => q.t > age + 1e-4).map((q) => ({ p: q.p, v: q.v, t: q.t - age })); } }
    const hits = S.cars.reduce((m, c) => Math.max(m, c.hitTick), -1), n = M.n = (M.n || 0) + 1;
    if (!M.raw || n - M.at >= 12 || hits !== M.hits) { M.raw = phys.predict(hold ? 160 + Math.ceil(hold / 3) : 160, 3); M.at = n; M.hits = hits; return M.raw; }
    const age = (n - M.at) / 120; return M.raw.filter((q) => q.t > age + 1e-4).map((q) => ({ p: q.p, v: q.v, t: q.t - age }));
  }
  /**
   * The finer touch: players this good place a ball in the air to a few degrees, the bots' controller does not. Right after
   * a hard touch (in the air, or on a pass) the ball is turned a little toward what the touch was for, and a shot in the
   * air gets the power of a clean hit: a shot away from the keeper, a pass to where a teammate will be, or the backboard.
   * Plain shots off the ground get nothing. Returns what it did (for the match's goal styles), or null.
   */
  /**
   * What the game itself could have done. A car in the air gets the pull of its boost and no more: the finer flying only bends that pull a little
   * (never past 1058 in all, next to nothing with the boost off). A hit gives the ball what the speed of the hit gives: 1.46 times it at the very
   * most (a full-on hit plus the game's extra push), and the ball's spin turns with it. On a roof the ball is held by friction, not by a hand.
   */
  const BOOST_PULL = 1058;
  function pushCar(phys, b, c, v, dt, most) {
    const a = mul(sub(v, c.v), 1 / dt); let w = a; const on = c.boost > 0 && (c.boosting || (b.lastOut && b.lastOut.boost));
    if (on) { const t = add(mul(c.f, BOOST_PULL), a), n = len(t), al = clamp(dot(t, c.f) / Math.max(1, n), -1, 1); let u = mul(t, Math.min(1, BOOST_PULL * P.capAir / Math.max(1, n))); if (al < P.capCone) { const sd = sub(t, mul(c.f, dot(t, c.f))), k = len(sd), m = len(u), ang = Math.acos(P.capCone); u = add(mul(c.f, m * P.capCone), mul(sd, m * Math.sin(ang) / Math.max(1, k))); } w = sub(u, mul(c.f, BOOST_PULL)); }
    else { const n = len(a); w = mul(a, Math.min(1, (most || P.capCoast) / Math.max(1, n))); }
    const q = add(c.v, mul(w, dt)); if (!q.every(Number.isFinite) || len(q) > 2300) return; phys.setCar(b.i, { p: c.p, f: c.f, r: c.r, u: c.u, v: q, w: c.w, boost: c.boost });
  }
  /** b's touch: the ball leaves with v, unless the hit was not hard enough for that */
  function hitBall(phys, b, A, p, v, free) {
    const c = A.cars[b.i], w = (b.past || []).reduce((m, q) => (q.k < c.hitTick && (!m || q.k > m.k) ? q : m), null); let u = v;
    if (w && !free) { const nb = norm(sub(w.bp, w.cp)), arm = sub(sub(w.bp, w.cp), mul(nb, 91)), W = w.cw || [0, 0, 0], spin = [W[1] * arm[2] - W[2] * arm[1], W[2] * arm[0] - W[0] * arm[2], W[0] * arm[1] - W[1] * arm[0]], rc = sub(w.cv, w.bv), cap = Math.max(len(rc), len(add(rc, spin))) * 0.86 + len(rc) * 0.6 + P.capHit, d = sub(v, w.bv), n = len(d); if (n > cap) { u = add(w.bv, mul(d, cap / n)); b.capped = (b.capped || 0) + 1; } }
    const o = A.ball.v, a = norm(o), z = norm(u), x = [a[1] * z[2] - a[2] * z[1], a[2] * z[0] - a[0] * z[2], a[0] * z[1] - a[1] * z[0]], sn = len(x), cs = dot(a, z); let s = A.ball.w; if (sn > 1e-4) { const k = mul(x, 1 / sn), kx = [k[1] * s[2] - k[2] * s[1], k[2] * s[0] - k[0] * s[2], k[0] * s[1] - k[1] * s[0]]; s = add(add(mul(s, cs), mul(kx, sn)), mul(k, dot(k, s) * (1 - cs))); } // (the spin turns with the ball)
    phys.setBall(p, u, s);
  }
  function touchHelp(phys, bots, A, kickoff) {
    if (!P.touch) return null; let did = null;
    // the ball on a dribbler's roof: soft hands keep it there (how well: his dribbling), so that there is a flick at the end of it
    for (const b of bots) { const D = b.drib, c = A.cars[b.i]; if (!D || !D.on || !c || !c.onGround || b.sk.q.drb <= 1.05) continue; const v = A.ball.v, rel = sub(A.ball.p, c.p); if (len(flat(rel)) > 120 || rel[2] > 190) continue; const k = P.roofHold * b.sk.k.drb * Math.min(1.6, b.sk.q.drb), lead = add(c.v, mul(flat(rel), -2.2)), n = [v[0] + (lead[0] - v[0]) * k, v[1] + (lead[1] - v[1]) * k, v[2] > 60 ? v[2] * (1 - k) : v[2]]; { const d = sub(n, v), m = len(d); phys.setBall(A.ball.p, add(v, mul(d, Math.min(1, P.capRoof / 120 / Math.max(0.01, m)))), A.ball.w); } }
    // ... and through the jump of a 180 or a late flick: the ball goes up with the car, just over its roof, until the flip
    for (const b of bots) { const q = b.seq, c = A.cars[b.i]; if (!q || !q.soft || !c || c.demoed) continue; const v = A.ball.v, rel = sub(A.ball.p, c.p); if (len(rel) > 250 || rel[2] < 50) continue; const k = P.softK * (0.55 + 0.45 * b.sk.k.drb), w = add(c.v, mul(sub([0, 0, P.softZ], rel), 5)), d = mul(sub(w, v), k), m = len(d); phys.setBall(A.ball.p, add(v, mul(d, Math.min(1, P.capSoft / 120 / Math.max(0.01, m)))), A.ball.w); }
    for (const b of bots) {
      const c = A.cars[b.i]; if (c && b.seq && b.seq.soft) { b.helped = c.hitTick; continue; } if (!c || c.demoed || c.hitTick < 0 || b.helped === c.hitTick || A.tick - c.hitTick < 2 || A.tick - c.hitTick > 8) continue; b.helped = c.hitTick;
      const p = A.ball.p, v = A.ball.v, sp = len(v), g = b.sign, gd = GOAL_Y - g * p[1], air = !c.onGround && c.p[2] > P.thAirZ, before = b.lastBy, mate = before && before.i !== b.i && before.team === b.team && A.tick - before.at < 420 ? before : null;
      bots.forEach((q) => { q.lastBy = { i: b.i, team: b.team, at: A.tick }; });
      // a block: the ball still going at his own goal after a keeper got his car behind it - a good one gets the full side of the car
      // onto it and it comes off him, out and to the side, instead of trickling on over him
      if (!kickoff && P.svBlock > 0 && b.svRole && g * v[1] < -60 && g * p[1] < -3000 && Math.abs(p[0]) < 1500) {
        const w = (b.past || []).reduce((m, q) => (q.k < c.hitTick && (!m || q.k > m.k) ? q : m), null), fr = w ? g * (w.bp[1] - w.cp[1]) : -999, n = w ? norm(sub(w.bp, w.cp)) : null;
        if (w && fr > P.svFront && g * n[1] > 0.1 && Math.random() < P.svBlock * (0.55 + 0.45 * b.sk.k.sav)) {
          const sx = Math.sign(v[0] * 0.4 + p[0] || 1), out = clamp(-g * w.bv[1] * 0.35, 350, 1100), q = [sx * Math.max(500, Math.abs(v[0]) * 0.7), g * out, clamp(v[2], 60, 550)]; hitBall(phys, b, A, p, q); b.blocks = (b.blocks || 0) + 1; did = { i: b.i, kind: 'save' }; bots.forEach((o) => { o.pred = null; }); continue;
        }
      }
      // a save goes out to the side, not back in front of the goal
      if (!kickoff && P.thSave > 0 && (b.saving || (b.aer && b.aer.save) || (b.seq && g * p[1] < -3800)) && g * p[1] < -2600 && sp > 300) {
        const sx = Math.sign(p[0] + v[0] * 0.25 || 1), n = norm([sx * 1, g * 0.55, 0]), h = norm(flat(v)), an = Math.acos(clamp(dot(n, h), -1, 1)) * 57.3, k = Math.min(1, P.thSave * b.sk.k.clr / Math.max(1, an)), d = norm(add(mul(h, 1 - k), mul(n, k))), fl = len(flat(v)) * (1 + 0.15 * k), q = [d[0] * fl, d[1] * fl, v[2]];
        if (g * q[1] > g * v[1] - 50) { hitBall(phys, b, A, p, q); did = { i: b.i, kind: 'save' }; bots.forEach((o) => { o.pred = null; }); } continue;
      }
      // a pinch: the ball squeezed between a fast car and the side wall. The physics lets it slip out at 90-130 km/h; in the game it is
      // fired out - so it gets that speed, toward their goal as far as the squeeze points that way
      if (!kickoff && P.gpinch && p[2] < 260 && gd > 1200) { // ... or against the floor, from above
        const w = (b.past || []).reduce((m, q) => (q.k < c.hitTick && (!m || q.k > m.k) ? q : m), null), rel = w ? sub(w.cv, w.bv) : null, e = w ? norm(sub(w.bp, w.cp)) : null, sq = w ? dot(rel, e) : 0;
        if (w && w.bp[2] < 118 && e[2] < P.gpDown && sq > P.gpSq && g * v[1] > 600 && !c.onGround) {
          const s = clamp(3000 + (sq - P.gpSq) * 1.2 + 400 * Math.random(), 3000, 5000), tg = [clamp(p[0] * 0.2 + gauss() * 380, -950, 950), g * (GOAL_Y + 60), 200 + 330 * Math.random()], q = sub(tg, p), T = len(q) / s, uh = norm([q[0] / T, q[1] / T, q[2] / T + 325 * T]), o = norm(v), an = Math.acos(clamp(dot(o, uh), -1, 1)) * 57.3, k = Math.min(1, P.gpTurn * b.sk.s / Math.max(1, an)), n = mul(norm(add(mul(o, 1 - k), mul(uh, k))), s);
          if (n.every(Number.isFinite)) { hitBall(phys, b, A, [p[0], p[1], Math.max(p[2], 95)], n, 1); b.gpinchT = A.tick / 120; b.gpinches = (b.gpinches || 0) + 1; b.did('groundpinch'); did = { i: b.i, kind: 'pinch' }; bots.forEach((q) => { q.pred = null; }); continue; }
        }
      }
      if (!kickoff && P.pinch && p[2] > 1830 && c.p[2] < p[2] - 40 && gd > 900 && gd < 8000) { // ... or against the ceiling, down at their goal
        const w = (b.past || []).reduce((m, q) => (q.k < c.hitTick && (!m || q.k > m.k) ? q : m), null), sq = w ? w.cv[2] - w.bv[2] : 0;
        if (w && sq > 380 && Math.random() < 0.6) { const s = clamp(2300 + (sq - 380) * 1.3, 2300, 3900), tg = [clamp(gauss() * 800, -2200, 2200), g * (GOAL_Y + 60), 200 + 520 * Math.random()], q = sub(tg, p), T = len(q) / s, n = [q[0] / T, q[1] / T, q[2] / T + 325 * T]; if (n.every(Number.isFinite)) { hitBall(phys, b, A, p, n, 1); b.cpinchT = A.tick / 120; b.did('ceilpinch'); did = { i: b.i, kind: 'pinch' }; bots.forEach((q2) => { q2.pred = null; }); continue; } }
      }
      if (!kickoff && P.pinch && Math.abs(p[0]) > 3650) {
        const w = (b.past || []).reduce((m, q) => (q.k < c.hitTick && (!m || q.k > m.k) ? q : m), null), sx = Math.sign(p[0]);
        if (w && Math.abs(w.bp[0]) > 4096 - P.pnWall && w.bp[2] < 1200) {
          const sq = sx * (w.cv[0] - w.bv[0]), e = norm(sub(w.bp, w.cp)), G2 = global; if (G2.PINDBG) G2.PINDBG.push([Math.round(sq), +(sx * e[0]).toFixed(2), Math.round(sp), Math.round(g * v[1]), b.pin ? 1 : 0]);
          if (sq > P.pnSq && sx * e[0] > 0.4 && g * v[1] > -300 && gd > 1500) {
            const s = clamp(3300 + (sq - P.pnSq) * 1.3 + 500 * Math.random(), 3300, P.pnMax), tg = [clamp(gauss() * 420, -1100, 1100), g * (GOAL_Y + 60), 250 + 250 * Math.random()], q = sub(tg, p), T = len(q) / s, u = [q[0] / T, q[1] / T, q[2] / T + 325 * T], uh = norm(u), o = norm([-sx * Math.max(300, Math.abs(v[0])), v[1], v[2]]), an = Math.acos(clamp(dot(o, uh), -1, 1)) * 57.3, k = Math.min(1, P.pnTurn * b.sk.s / Math.max(1, an)), n = mul(norm(add(mul(o, 1 - k), mul(uh, k))), s);
            if (n.every(Number.isFinite) && g * n[1] > 0) { hitBall(phys, b, A, p, n, 1); b.pinchT = A.tick / 120; b.pinches = (b.pinches || 0) + 1; b.did('kuxir'); b.pin = null; did = { i: b.i, kind: 'pinch' }; bots.forEach((q) => { q.pred = null; }); continue; }
          }
        }
      }
      if (!kickoff && !b.saving && c.onGround && Math.abs(c.u[0]) > 0.75) { const u = (b.sk.s > 0.3 && Math.random() < odds(P.wallAir, b.sk.q.adr) && b.startWallAir(A)) || b.startCeil(A) || b.startWallAir(A); if (u) { hitBall(phys, b, A, p, u); did = { i: b.i, kind: 'ceiling' }; bots.forEach((o) => { o.pred = null; }); continue; } }
      if (!kickoff && b.wall && c.onGround) { // the push up the wall: a few degrees toward the line it was meant to take
        if (c.u[2] > 0.95) { const d = norm([b.wall.sx, g * P.wuFwd, 0]), h = norm(flat(v)), an = Math.acos(clamp(dot(d, h), -1, 1)) * 57.3, k = Math.min(1, P.wuTurn / Math.max(1, an)), n = norm(add(mul(h, 1 - k), mul(d, k))), f = clamp(len(flat(v)), P.wuPush, 2300); hitBall(phys, b, A, p, [n[0] * f, n[1] * f, Math.min(v[2], 40)]); b.wall.hit = A.tick / 120; did = { i: b.i, kind: 'wall' }; bots.forEach((q) => { q.pred = null; }); } continue;
      }
      if (b.hoodT != null && A.tick / 120 - b.hoodT < 0.12) continue; // (popping it off the roof)
      if (kickoff || b.saving || (b.aer && b.aer.save) || b.carry || sp < 700) continue; // (saves, dribbles and clearances are as they are)
      const ceilHit = !c.onGround && ((b.ceilT != null && A.tick / 120 - b.ceilT < 2.4) || (b.tapT != null && A.tick / 120 - b.tapT < 2.4)); const aimed = b.passAim != null && A.tick / 120 - b.passAim < 0.8, sk1 = b.sk.k, lim = aimed ? sk1.pac : b.flickT != null && A.tick / 120 - b.flickT < 0.35 ? sk1.flk : !c.onGround ? (sk1.fin + sk1.aer) / 2 : sk1.fin, flick = b.flickT != null && A.tick / 120 - b.flickT < 0.35, won = ceilHit || (b.resetFlipT != null && A.tick / 120 - b.resetFlipT < 0.45), deep = g * p[1] < -1200, special = !deep && !aimed && (air || flick || mate), across = !special && (aimed ? true : deep ? P.thDeep > 0 && g * v[1] > 300 : g * p[1] > -1200 && (Math.abs(p[0]) > 1500 || gd > P.thAcross)); 
      // a plain shot along the ground, nothing set up: pros miss those too, and a set defence deals with them
      if (!special && !deep && !aimed && P.thPlain > 0 && g * v[1] > 500 && gd < 6500 && b.plainAt !== c.hitTick) {
        const t = gd / (g * v[1]), x = p[0] + v[0] * t; if (Math.abs(x) < 1000 && t < 3) { b.plainAt = c.hitTick; const a = gauss() * P.thPlain / 57.3, ca = Math.cos(a), sa = Math.sin(a), n = [v[0] * ca - v[1] * sa, v[0] * sa + v[1] * ca, v[2] + Math.abs(gauss()) * 40]; hitBall(phys, b, A, p, n); did = { i: b.i, kind: 'plain' }; bots.forEach((q) => { q.pred = null; }); }
        continue;
      }
      if (!special && !across) continue;
      const hit = (tg, s) => { const e = sub(tg, p), d = len(e), T = d / s, u = [e[0] / T, e[1] / T, e[2] / T + 325 * T], ul = len(u); return { u, dev: Math.acos(clamp(dot(u, v) / (ul * sp), -1, 1)) * 57.3 }; };
      const turn = (H, max) => { const k = Math.min(1, max / Math.max(0.01, H.dev)), a = norm(v), z = norm(H.u), n = norm(add(mul(a, 1 - k), mul(z, k))); return mul(n, len(H.u) * k + sp * (1 - k)); };
      let w = null, kind = null, cover = 900; const opp = A.cars.filter((q) => q.team !== c.team && !q.demoed);
      // up by the side wall with room: a soft touch at his own speed, and he carries it on through the air
      if (air && P.wallCarry > 0 && !ceilHit && !won && !flick && !aimed && Math.abs(p[0]) > P.wcX && p[2] > 330 && gd > P.wcNear && gd < 7400 && c.boost > P.wcBoost && g * c.v[1] > P.wcFwd && !b.ceil && !b.carry && opp.every((q) => len(sub(q.p, p)) > P.wcOpp)) {
        const tgl = norm([-p[0], g * gd, 0]), rl = sub(p, c.p); if (dot(flat(rl), tgl) > -20 && rl[2] > -40 && Math.random() < Math.min(1, P.wallCarry * lim) * Math.min(1.2, odds(1, b.sk.q.adr))) {
          const q = [c.v[0] * 0.85 + tgl[0] * P.wcLead, c.v[1] * 0.95 + tgl[1] * P.wcLead, clamp(c.v[2] + P.wcUp, 150, Math.sqrt(1300 * Math.max(200, 1700 - p[2])))]; hitBall(phys, b, A, p, q); b.aer = b.seq = b.wall = null; b.carry = { t: 0 }; b.wallAirT = A.tick / 120; b.wallCarries = (b.wallCarries || 0) + 1; did = { i: b.i, kind: 'carry' }; bots.forEach((q) => { q.pred = null; }); continue;
        }
      }
      // a shot: inside the frame, as far from whoever is near the goal as the turn allows
      if (special && gd > 250 && gd < P.thShotD && g * v[1] > 250) {
        const s = clamp(0.9 + 0.1 * b.sk.q.pow, 0.9, 1.12) * Math.min(P.thMax, won ? Math.max(sp, P.thFlipV + 500 * Math.random()) : flick ? Math.max(sp, P.thFlickV + 500 * Math.random()) : Math.max(sp, 900) * (air ? 1 + P.thPower * lim : 1.05)), max = (ceilHit ? P.thCeil : won ? P.thFlip : flick ? P.thFlickDeg : air ? P.thAir : P.thPass1) * lim; let best = null;
        for (const x of [-730, -480, -200, 200, 480, 730]) for (const z of [130, 330, 520]) { const H = hit([x, g * (GOAL_Y + 60), z], s); if (H.dev > max * 1.25) continue; const near = opp.reduce((m, q) => { const t = gd / Math.max(300, g * H.u[1]); return g * q.p[1] > GOAL_Y - 1700 ? Math.min(m, Math.hypot(q.p[0] + q.v[0] * Math.min(0.5, t) - x, q.p[2] - z)) : m; }, 900); const r = H.dev / max - near / 900 * P.thAway; if (!best || r < best.r) best = Object.assign(H, { r, near }); }
        if (best) { w = turn(best, max); kind = 'shot'; cover = best.near; }
      }
      // round the corner: off the side wall and in, when somebody stands in the way or there is no angle
      if ((!w || cover < 620) && special && !ceilHit && P.bkK > 0 && gd > 1500 && gd < 5600 && g * v[1] > 200 && Math.random() < P.bkK * (b.bkF = b.sk.k.fin)) {
        const s = clamp(Math.max(sp, 2700 + 700 * Math.random()), 2400, 3600), dy = GOAL_Y - g * p[1]; let bk = null;
        for (const sx of [-1, 1]) for (let q = 0.2; q < 0.85; q += 0.05) { const y1 = dy * q, wx = sx * 4003, r1 = Math.abs(wx - p[0]) / y1, x2 = 4003 - r1 * P.bkOut * (dy - y1); if (Math.abs(x2) > 560) continue; for (const zw of [300, 600, 950, 1300]) { const H = hit([wx, p[1] + g * y1, zw], s); if (H.dev > P.bkTurn) continue; const t1 = y1 / (g * H.u[1]), t2 = (dy - y1) / (0.713 * g * H.u[1]), zg = zw + 0.71 * (H.u[2] - 650 * t1) * t2 - 325 * t2 * t2; if (!(t1 > 0) || zg > 520 || t1 + t2 > P.bkTime) continue; const r = H.dev + Math.abs(x2) / 40 + (t1 + t2) * 8; if (!bk || r < bk.r) bk = Object.assign(H, { r }); } }
        if (bk) { hitBall(phys, b, A, p, turn(bk, P.bkTurn)); b.banks = (b.banks || 0) + 1; b.did('bank'); did = { i: b.i, kind: 'shot' }; bots.forEach((q) => { q.pred = null; }); continue; }
      }
      // on purpose off their backboard, to finish it himself: only with the shot itself closed, high enough, boost left to stay up for it
      if ((!w || cover < P.dtCover) && special && air && !ceilHit && !won && !flick && P.dtap > 0 && gd > 900 && gd < P.dtD && p[2] > 420 && c.boost > 18 && g * v[1] > 400 && Math.random() < odds(P.dtap, b.sk.q.tap) * lim) {
        const H = hit([clamp(p[0] * 0.3, -700, 700), g * 5025, P.dtZ + 200 * Math.random()], clamp(sp, P.dtV, 2700)); if (H.dev < P.dtTurn) { const T0 = A.tick / 120; hitBall(phys, b, A, p, turn(H, P.dtTurn)); b.tapT = T0; b.taps = (b.taps || 0) + 1; b.ceil = { tap: 1, was: 1, fall: T0, t0: T0, at: T0 + 1, meet: p }; b.aer = b.carry = b.seq = null; did = { i: b.i, kind: 'board' }; bots.forEach((q) => { q.pred = null; }); continue; }
      }
      // no shot in it, or somebody has it covered: to a teammate who is free - in front of their goal, or ahead up the field
      const eye = clamp(b.sk.q.vis, 0.6, 2.4); // a playmaker sees the pass where others shoot
      if ((!w || (cover < P.thCover + 520 * Math.max(0, eye - 1) && !won)) && sp > 900 - 350 * Math.max(0, eye - 1)) {
        let m = null; if (aimed && b.lastPl && b.lastPl.tg) { const L = b.lastPl, H = hit(L.tg, clamp(len(sub(L.tg, p)) / Math.max(0.4, L.tb - 0.1), 1100, 2600)); if (H.dev < P.thPass * lim * 1.75) m = Object.assign(H, { j: L.j }); }
        if (P.pm) { // every pass this touch could be: to each teammate, short or into his run, flat or chipped, soft or firm
          let top = null; const limit = P.thPass * lim * (aimed ? 1.75 : 1.3) * (0.7 + 0.3 * eye); A.cars.forEach((q, j) => {
            if (j === b.i || q.team !== c.team || q.demoed) return; const far = len(flat(sub(q.p, p))); if (far < 700 || far > 6200) return;
            for (const pace of [1200, 1700, 2300]) { const t0 = far / pace; for (const fw of [0, 450, 1000]) for (const zz of [110, P.thPassZ]) {
              const y = g * (q.p[1] + q.v[1] * t0 * 0.75) + fw, x = (q.p[0] + q.v[0] * t0 * 0.75) * (y > 2600 ? 0.75 : 1), tg = [clamp(x, -3400, 3400), g * clamp(y, -4300, GOAL_Y - 800), zz], ahead = g * tg[1] - g * p[1]; if (ahead < (gd < 4200 ? -2700 : 300)) continue;
              const H = hit(tg, pace); if (H.dev > limit) continue; const M = passMargin(A, c.team, j, p, H.u, tg, len(sub(tg, p)) / pace);
              const near = clamp(1 - (GOAL_Y - g * tg[1]) / 6500, 0, 1) * (Math.abs(tg[0]) < 1500 ? 1 : 0.5); if (M.m < P.pmMin - near * P.pmDare || M.late > 0.9) continue; // (in front of their goal a risk is worth it)
              const v = Math.min(M.m, 0.7) + near * P.pmGoal - M.late * 0.3 - H.dev / 200; if (!top || v > top.v) top = Object.assign(H, { j, v, tg });
            } }
          });
          m = top && (!w || top.v > P.pmOver - 0.35 * (eye - 1)) ? top : null; if (!m && aimed) b.passAim = null;
        } else if (!m) m = A.cars.map((q, j) => [q, j]).filter(([q, j]) => { if (j === b.i || q.team !== c.team || q.demoed) return false; const up = g * (q.p[1] - p[1]), md = GOAL_Y - g * q.p[1], far = len(flat(sub(q.p, p))); return aimed ? far > 800 && up > (gd < 4200 ? -2900 : -900) : deep || gd > 5200 ? up > 900 && far > 1500 && far < 6500 && md > 900 : md < 5200 && md > 500 && Math.abs(q.p[0]) < 2700 && far > 1000; }).map(([q, j]) => {
          const pace = clamp(sp, 1200, deep || gd > 5200 ? 2900 : 2100), t = len(sub(q.p, p)) / pace, up = deep || gd > 5200 ? 120 : q.boost > 25 ? P.thPassZ : 130, lead = [q.p[0] + q.v[0] * t * 0.85, q.p[1] + q.v[1] * t * 0.9 + g * 350, up], y = clamp(g * lead[1], -4000, GOAL_Y - 700), x = clamp(lead[0], -1 * (deep ? 3200 : 1500), deep ? 3200 : 1500), H = hit([x, g * y, up], pace);
          return Object.assign(H, { j, foe: opp.reduce((n, o) => Math.min(n, len(flat(sub(add(o.p, mul(o.v, t * 0.5)), [x, g * y, 0])))), 2500) });
        }).filter((H) => H.dev < P.thPass * lim * (aimed ? 1.9 : 1.3) && H.foe > (w ? 1000 : aimed ? 350 : P.thFree)).sort((x, y) => x.dev - x.foe / 60 - y.dev + y.foe / 60)[0];
        if (m) { w = turn(m, P.thPass * lim * (aimed ? 1.6 : 1) * (0.7 + 0.3 * eye)); kind = 'pass'; b.passAim = null; const mb = bots.find((q) => q.i === m.j); if (mb) { if (m.tg) mb.runTo = { tg: m.tg, until: A.tick / 120 + 0.6, tb: 0.8 }; mb.passT = A.tick / 120; mb.gaveT = null; mb.drib = null; } b.gaveT = A.tick / 120; b.passT = null; b.aer = null; b.wantDrib = false; }
      }
      // up in front of their goal with no way in: off the backboard, for himself or whoever follows
      if (!w && air && gd < 3600 && g * v[1] > 200 && p[2] > 350) { const H = hit([clamp(p[0] * 0.35, -900, 900), g * 5030, 1000 + 250 * Math.random()], Math.max(1300, Math.min(sp, 2500))); if (H.dev < P.thBoard * lim) { w = turn(H, P.thBoard * lim); kind = 'board'; } }
      if (!w || !w.every(Number.isFinite)) continue; const wl = len(w); if (wl > 5900) w = mul(w, 5900 / wl); hitBall(phys, b, A, p, w); did = { i: b.i, kind }; bots.forEach((q) => { q.pred = null; });
    }
    return did;
  }
  function airAssist(phys, bots, S, dt) {
    // the ball on a roof: held near the middle of it by a small push (never more than P.dbHold)
    const db = bots.find((b) => b.drib && b.drib.on);
    if (db) { const c = S.cars[db.i], r = sub(S.ball.p, c.p); if (c && c.onGround && r[2] > 60 && r[2] < 300 && len(flat(r)) < 190) { const e = add(mul(c.f, dot(r, c.f) - (db.drib.lead || 14)), mul(c.r, dot(r, c.r))), dv = flat(sub(sub(flat(c.v), flat(S.ball.v)), mul(e, 9))), n = len(dv), k = Math.min(n, P.dbHold * dt), v = add(S.ball.v, mul(dv, k / Math.max(1, n))); if (v[2] > c.v[2] + 40) v[2] -= Math.min(P.dbSoft * dt, v[2] - c.v[2] - 40); /* (caught softly) */ if (v.every(Number.isFinite)) phys.setBall(S.ball.p, v, S.ball.w); } }
    if (!(P.assistAcc > 0)) return;
    bots.forEach((b) => {
      const c = S.cars[b.i]; if (!c || c.onGround || c.demoed) return;
      if (b.seq && b.seq.kind === 'airshow') { // (beside the ball while he turns, into it with the flip)
        const r = sub(S.ball.p, c.p), d = len(r), w = sub(add(S.ball.v, mul(norm(r), b.seq.fl ? P.muIn : clamp((d - 150) * 3, -260, 320))), c.v), n = len(w), v = add(c.v, mul(w, Math.min(1, P.assistAcc * dt * (0.4 + 0.6 * b.sk.k.aer) / Math.max(1, n)))); pushCar(phys, b, c, v, dt); return;
      }
      if (b.seq && b.seq.kind === 'airtrick') { // (no boost into a flip that is under way; into a pop he leans a little, to the ball)
        if (!b.seq.st && b.seq.t > 0.04 && b.seq.t < 0.32) { const r = sub(S.ball.p, c.p), w = sub(add(S.ball.v, mul(norm(r), P.muIn)), c.v), n = len(w), v = add(c.v, mul(w, Math.min(1, P.assistAcc * dt * (0.4 + 0.6 * b.sk.k.aer) / Math.max(1, n)))); pushCar(phys, b, c, v, dt); } return; }
      // boost lasts longer in the bot's own aerials and dribbles (part of what it burns is given back): with the real tank -
      // three seconds - an air dribble from midfield never reaches the goal
      const back = P.airSaver > 0 && (b.aer || b.carry || b.ceil) && b.lastOut && b.lastOut.boost && c.boost > 0 ? Math.min(100, c.boost + P.airSaver * 33.3 * dt) : null;
      if (back != null) { c.boost = back; phys.setCar(b.i, { p: c.p, f: c.f, r: c.r, u: c.u, v: c.v, w: c.w, boost: back }); }
      if (P.assistBoostOnly && c.boost <= 0) return; // no boost left: no push (a coasting car pushed along looks like floating)
      // the keeper off the ground: he steers his jump or dive onto the ball's path, as far as a good player could
      if (P.svAcc > 0 && b.svRole && !b.aer && !b.carry && !b.ceil) {
        let best = null; for (let t = 0.03; t <= 0.7; t += 0.03) { const e = sub(add(S.ball.p, add(mul(S.ball.v, t), [0, 0, -0.5 * G * t * t])), add(c.p, add(mul(c.v, t), [0, 0, -0.5 * G * t * t]))), d = len(e); if (!best || d < best.d - 1) best = { d, e, t }; }
        const reach = P.svReach * (0.5 + 0.5 * b.sk.k.sav) * (0.75 + 0.25 * b.sk.q.sav); if (best && best.d > 95 && best.d < 140 + reach * P.svWide) { const n = mul(best.e, 1 / best.d), a = Math.min((best.d - 80) / Math.max(0.05, best.t), P.svAcc * dt), v = add(c.v, mul(n, a)); pushCar(phys, b, c, v, dt); return; }
      }
      const k = P.assistAcc * (1 - P.assistSkill * (1 - b.sk.k.aer)) * dt * (b.ceil ? P.ceilHelp : 1); let dv = null;
      if (b.aer && b.aer.rdv) dv = mul(b.aer.rdv, 0.12);
      else if (b.ceil ? b.ceil.fall && b.ceil.hp : b.aer && b.aer.hp && b.aer.tRem > -0.15 && b.aer.tRem < P.assistMaxT) {
        // where the car would be at the touch if it coasted, and the miss across its nose (boost handles the rest)
        const H = b.ceil || b.aer, T = Math.max(0.06, H.tRem), miss = sub(H.hp, add(add(c.p, mul(c.v, T)), [0, 0, -0.5 * G * T * T]));
        dv = mul(sub(miss, mul(c.f, dot(miss, c.f))), 1 / T);
      } else if (b.carry && b.carry.rs && b.carry.rs.dv) { // the last touch of course for a flip reset
        const q = b.carry.rs.dv, n = len(q), v = add(c.v, mul(q, Math.min(1, k * P.rsHelp / Math.max(1, n)))); pushCar(phys, b, c, v, dt, b.carry.rs.last ? P.capLast : 0); return; // (the last few centimetres before the wheels are on: fine control, less than the pull of the boost)
      } else if (b.carry && b.carry.spot && P.assistCarry) {
        dv = add(mul(sub(b.carry.spot, c.p), 3), sub(b.carry.bv || c.v, c.v));
      }
      if (!dv) return;
      // pushed along the nose (as boost would) when the nose points the way it is needed, with only a little across
      // it - so cars fly the way they point instead of drifting sideways
      const fwd = Math.max(0, dot(dv, c.f)), side = sub(dv, mul(c.f, dot(dv, c.f)));
      const last = (b.ceil || b.aer) && (b.ceil || b.aer).tRem < P.strikeT; // the last instant before the strike: correct fully, too brief to read as drift
      dv = add(mul(c.f, fwd), mul(side, last ? P.assistSideLast : P.assistSide));
      const l = len(dv); if (l < 1) return;
      // the push is the boost's: light it this tick if the bot had let go (real boost used, the flame shows)
      if (P.assistBoostOnly && fwd > 50 && b.lastOut && !b.lastOut.boost) { b.lastOut = Object.assign({}, b.lastOut, { boost: true }); phys.control(b.i, b.lastOut); }
      let v = add(c.v, mul(dv, Math.min(1, k / l)));
      if (!v.every(Number.isFinite)) return; // never hand the physics a bad state
      if (len(v) > 2300) v = mul(v, 2300 / len(v)); // and never past a car's top speed
      pushCar(phys, b, c, v, dt);
    });
  }
  global.RLBots = { MECH, FL, CH, SHOW, touchHelp, readPath, planHit, airAssist, Bot, teamRoles, skillOf, P };
})(typeof window !== 'undefined' ? window : globalThis);
