// A small C interface to RocketSim (MIT, github.com/ZealanL/RocketSim) for the browser: one Soccar arena, cars driven by
// controller inputs, a flat float buffer for the state. The arena meshes are our own (see tools/arenamesh.py).
#include "RocketSim.h"
#include <emscripten.h>
using namespace RocketSim;

static Arena* A = nullptr;
static Arena* P = nullptr; // ball-only arena for predictions
static float pred[6 * 400];
static std::vector<Car*> cars;
static int goalTeam = -1;
static float buf[16 + 8 * 40];
enum { CAR_FLOATS = 40 };

static void putV(float* p, const Vec& v) { p[0] = v.x; p[1] = v.y; p[2] = v.z; }

extern "C" {
EMSCRIPTEN_KEEPALIVE int rs_init(uint8_t* data, int len) {
	std::map<GameMode, std::vector<FileData>> m;
	m[GameMode::SOCCAR].push_back(FileData(data, data + len));
	RocketSim::InitFromMem(m, true);
	return 1;
}
EMSCRIPTEN_KEEPALIVE int rs_new_arena(float tickRate) {
	if (A) delete A;
	if (P) { delete P; P = nullptr; }
	cars.clear(); goalTeam = -1;
	A = Arena::Create(GameMode::SOCCAR, ArenaConfig(), tickRate);
	A->SetGoalScoreCallback([](Arena*, Team t, void*) { goalTeam = (int)t; }, nullptr);
	return 1;
}
EMSCRIPTEN_KEEPALIVE int rs_add_car(int team) {
	Car* c = A->AddCar(team ? Team::ORANGE : Team::BLUE, CAR_CONFIG_OCTANE);
	cars.push_back(c);
	return (int)cars.size() - 1;
}
EMSCRIPTEN_KEEPALIVE void rs_controls(int i, float thr, float st, float p, float y, float r, int jump, int boost, int hb) {
	CarControls& c = cars[i]->controls;
	c.throttle = thr; c.steer = st; c.pitch = p; c.yaw = y; c.roll = r; c.jump = jump; c.boost = boost; c.handbrake = hb;
}
EMSCRIPTEN_KEEPALIVE void rs_step(int n) { A->Step(n); }
EMSCRIPTEN_KEEPALIVE void rs_kickoff(int seed) { A->ResetToRandomKickoff(seed); goalTeam = -1; }
EMSCRIPTEN_KEEPALIVE int rs_goal() { int g = goalTeam; goalTeam = -1; return g; }
EMSCRIPTEN_KEEPALIVE double rs_tick() { return (double)A->tickCount; }
// state: [0..2] ball pos, [3..5] vel, [6..8] ang vel, [9] tick, then per car CAR_FLOATS from 16
EMSCRIPTEN_KEEPALIVE float* rs_state() {
	BallState bs = A->ball->GetState();
	putV(buf, bs.pos); putV(buf + 3, bs.vel); putV(buf + 6, bs.angVel); buf[9] = (float)A->tickCount;
	for (size_t i = 0; i < cars.size() && i < 8; i++) {
		CarState s = cars[i]->GetState(); float* p = buf + 16 + i * CAR_FLOATS;
		putV(p, s.pos); putV(p + 3, s.rotMat.forward); putV(p + 6, s.rotMat.right); putV(p + 9, s.rotMat.up);
		putV(p + 12, s.vel); putV(p + 15, s.angVel);
		p[18] = s.boost; p[19] = s.isOnGround; p[20] = s.hasJumped; p[21] = s.hasDoubleJumped; p[22] = s.hasFlipped;
		p[23] = s.isFlipping; p[24] = s.flipTime; p[25] = s.isJumping; p[26] = s.jumpTime; p[27] = s.isBoosting;
		p[28] = s.isSupersonic; p[29] = s.isDemoed; p[30] = s.demoRespawnTimer; p[31] = s.handbrakeVal;
		p[32] = s.ballHitInfo.isValid ? (float)s.ballHitInfo.tickCountWhenHit : -1; p[33] = s.airTime;
		int wc = 0; for (int w = 0; w < 4; w++) wc += s.wheelsWithContact[w]; p[34] = wc;
		putV(p + 35, s.flipRelTorque); p[38] = s.isAutoFlipping;
	}
	return buf;
}
EMSCRIPTEN_KEEPALIVE void rs_set_ball(float x, float y, float z, float vx, float vy, float vz, float wx, float wy, float wz) {
	BallState s = A->ball->GetState();
	s.pos = Vec(x, y, z); s.vel = Vec(vx, vy, vz); s.angVel = Vec(wx, wy, wz);
	A->ball->SetState(s);
}
EMSCRIPTEN_KEEPALIVE void rs_set_car(int i, float* v) { // pos3 fwd3 right3 up3 vel3 angvel3 boost
	CarState s = cars[i]->GetState();
	s.pos = Vec(v[0], v[1], v[2]); s.rotMat = RotMat(Vec(v[3], v[4], v[5]), Vec(v[6], v[7], v[8]), Vec(v[9], v[10], v[11]));
	s.vel = Vec(v[12], v[13], v[14]); s.angVel = Vec(v[15], v[16], v[17]); s.boost = v[18];
	cars[i]->SetState(s);
}
// ball prediction: from the current ball state, n samples every `stride` ticks: x y z vx vy vz each (cars ignored)
EMSCRIPTEN_KEEPALIVE float* rs_predict(int n, int stride) {
	if (!P) P = Arena::Create(GameMode::SOCCAR, ArenaConfig(), A->GetTickRate());
	P->ball->SetState(A->ball->GetState());
	if (n > 400) n = 400;
	for (int i = 0; i < n; i++) {
		P->Step(stride);
		BallState s = P->ball->GetState();
		putV(pred + i * 6, s.pos); putV(pred + i * 6 + 3, s.vel);
	}
	return pred;
}
// boost pads: count, then x y z isBig isActive cooldown each
static float pads[1 + 6 * 64];
EMSCRIPTEN_KEEPALIVE float* rs_pads() {
	auto& P = A->GetBoostPads(); int n = (int)P.size(); if (n > 64) n = 64; pads[0] = (float)n;
	for (int i = 0; i < n; i++) { float* q = pads + 1 + i * 6; BoostPadState s = P[i]->GetState(); putV(q, P[i]->config.pos); q[3] = P[i]->config.isBig; q[4] = s.isActive; q[5] = s.cooldown; }
	return pads;
}
EMSCRIPTEN_KEEPALIVE void rs_set_car_ground(int i, int onGround) { CarState s = cars[i]->GetState(); s.isOnGround = onGround; cars[i]->SetState(s); }
}
