/**
 * 모듈형 3D 유니폼 — 모델 구조(스키닝·머리 뼈 고정·옷 속 몸 제거)와 구단·선수 연동, 이적 시 자동 변경
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { createNewCareer } from '../../data/newGameTemplate';
import { resolveUniformKit, teamLogoUrls } from '../../live3d/uniformKit';
import { GLOVE_MASK_FROM_CM, gloveMatrix, wearGlove } from '../../live3d/scene/gloveFit';
import { ATHLETE_BODY_URLS } from '../../live3d/assetRegistry';
import { buildLive3DSnapshot, foreignBody, teamLook, toPerson } from '../../live3d/snapshot';
import type { Live3DBody } from '../../live3d/types';
import type { Player, TeamId } from '../../types/kbo';
import { hasUniformDesign } from '../../live3d/uniformDesigns';
import { setActiveCustomTeamLogos } from '../../utils/customTeamLogoRegistry';
import { runAiClubTradesInPlace } from '../aiClubTradeEngine';
import { LiveBaseballGame } from '../liveGameEngine';
import { SeededRng } from '../rng';
import { prepareLiveUserGame } from '../simulator';

// ── 1. 모델 파일 ──
interface Gltf {
  nodes: { name: string; mesh?: number; skin?: number; children?: number[]; extras?: { curl?: number[] } }[];
  meshes: { name: string; primitives: { attributes: Record<string, number>; indices: number }[] }[];
  skins: { joints: number[]; inverseBindMatrices: number }[];
  accessors: { bufferView: number; componentType: number; count: number; type: string }[];
  bufferViews: { byteOffset?: number }[];
}
function readGlb(path: string) {
  const b = fs.readFileSync(path);
  const len = b.readUInt32LE(12);
  const g = JSON.parse(b.toString('utf8', 20, 20 + len)) as Gltf;
  const view = (i: number) => 20 + len + 8 + (g.bufferViews[g.accessors[i].bufferView].byteOffset ?? 0);
  return { b, g, view, bones: g.skins[0].joints.map((j) => g.nodes[j].name) };
}
const model = readGlb('public/live3d/models/athlete.glb');
const base = readGlb('public/live3d/models/player.glb');
assert.ok(model.b.length < 1_500_000, '모델 용량');
for (const bone of base.bones) assert.ok(model.bones.includes(bone), `기존 모션용 뼈 ${bone}`);

// 기본 자세(역바인드 행렬)가 기존 모델과 같아야 기존 모션·장비 위치를 그대로 쓸 수 있음
const ibm = (m: typeof model, bone: string) => {
  const o = m.view(m.g.skins[0].inverseBindMatrices) + m.bones.indexOf(bone) * 64;
  return Array.from({ length: 16 }, (_, i) => m.b.readFloatLE(o + i * 4));
};
for (const bone of base.bones) ibm(model, bone).forEach((v, i) => assert.ok(Math.abs(v - ibm(base, bone)[i]) < 0.02, `${bone} 기본 자세`));

const node = (n: string) => model.g.nodes.find((x) => x.name === n && x.mesh !== undefined)!;
for (const n of ['Jersey', 'Pants', 'Skin', 'Scalp']) assert.equal(node(n).skin, 0, `${n} 같은 스켈레톤에 스키닝`);
const capIdx = model.g.nodes.indexOf(node('Cap'));
assert.equal(node('Cap').skin, undefined);
assert.ok(model.g.nodes.find((x) => x.name === 'mixamorig:Head')!.children!.includes(capIdx), '모자는 머리 뼈의 자식');
assert.equal(model.g.nodes.filter((x) => x.extras?.curl?.length === 3).length, 30, '손가락 굽힘 축');

/** 메시의 점마다 가장 큰 가중치를 가진 뼈 */
const mainBones = (name: string) => {
  const at = model.g.meshes[node(name).mesh!].primitives[0].attributes;
  const j = model.view(at.JOINTS_0);
  const w = model.view(at.WEIGHTS_0);
  return Array.from({ length: model.g.accessors[at.POSITION].count }, (_, i) => {
    const ws = [0, 1, 2, 3].map((c) => model.b[w + i * 4 + c]);
    assert.equal(ws[0] + ws[1] + ws[2] + ws[3], 255, `${name} 가중치 합`);
    return model.bones[model.b[j + i * 4 + ws.indexOf(Math.max(...ws))]];
  });
};
assert.equal(mainBones('Skin').filter((b) => /Hips|Leg|Foot|Toe|Spine$|Spine1/.test(b)).length, 0, '상·하의 속 몸은 모델에 없음 (클리핑 방지)');
assert.ok(mainBones('Jersey').some((b) => b.endsWith('LeftArm')) && mainBones('Pants').some((b) => b.endsWith('RightLeg')));

// 외국인 선수 모델 3종도 같은 뼈대·부품
for (const url of Object.values(ATHLETE_BODY_URLS)) {
  const m = readGlb('public' + url);
  assert.ok(m.b.length < 1_500_000, url);
  for (const bone of base.bones) {
    assert.ok(m.bones.includes(bone), url + bone);
    ibm(m, bone).forEach((v, i) => assert.ok(Math.abs(v - ibm(base, bone)[i]) < 0.02, url + bone));
  }
  for (const n of ['Jersey', 'Pants', 'Cap', 'Skin', 'Scalp']) assert.ok(m.g.nodes.some((x) => x.name === n && x.mesh !== undefined), url + n);
}

// ── 1-2. 글러브: 낀 손의 손바닥·손가락만 가리고, 벗으면 복원 ──
for (const path of ['/live3d/models/athlete.glb', ...Object.values(ATHLETE_BODY_URLS)]) {
  const m = readGlb('public' + path);
  const pr = m.g.meshes[m.g.nodes.find((x) => x.name === 'Skin')!.mesh!].primitives[0];
  const count = m.g.accessors[pr.attributes.POSITION].count;
  const at = (k: string) => m.view(pr.attributes[k]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => m.b.readFloatLE(at('POSITION') + i * 4)), 3));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(Uint8Array.from({ length: count * 4 }, (_, i) => m.b[at('JOINTS_0') + i]), 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from({ length: count * 4 }, (_, i) => m.b[at('WEIGHTS_0') + i] / 255), 4));
  geo.setIndex(Array.from({ length: m.g.accessors[pr.indices].count }, (_, i) => m.b.readUInt16LE(m.view(pr.indices) + i * 2)));
  const inverses = m.bones.map((b) => new THREE.Matrix4().fromArray(ibm(m, b)));
  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial());
  mesh.bind(new THREE.Skeleton(m.bones.map((b) => Object.assign(new THREE.Bone(), { name: b.replace(':', '') })), inverses), new THREE.Matrix4());
  const handY = (bone: string, i: number) => new THREE.Vector3().fromBufferAttribute(geo.getAttribute('position') as THREE.BufferAttribute, i).applyMatrix4(inverses[m.bones.indexOf('mixamorig:' + bone)]);
  for (const side of ['Left', 'Right'] as const) {
    const other = side === 'Left' ? 'Right' : 'Left';
    const glove = new THREE.Group();
    const worn = wearGlove({ model: mesh, glove, side });
    worn.setWorn(true);
    assert.notEqual(mesh.geometry, geo);
    const used = [...new Set(Array.from(mesh.geometry.index!.array))];
    const all = [...new Set(Array.from(geo.index!.array))];
    const near = (bone: string) => (i: number) => handY(bone, i).length() < 24;
    const beyond = (bone: string) => (i: number) => near(bone)(i) && handY(bone, i).y > GLOVE_MASK_FROM_CM;
    assert.equal(used.filter(beyond(side + 'Hand')).length, 0, path + side + ' 글러브 속 손이 남지 않음');
    assert.equal(used.filter(beyond(other + 'Hand')).length, all.filter(beyond(other + 'Hand')).length, path + ' 반대 손은 그대로');
    const wrist = (i: number) => near(side + 'Hand')(i) && handY(side + 'Hand', i).y < 0;
    assert.ok(all.some(wrist) && used.filter(wrist).length >= all.filter(wrist).length * 0.95, path + ' 손목·팔은 그대로');
    worn.setWorn(false);
    assert.equal(mesh.geometry, geo, '글러브를 벗으면 손 복원');
    assert.equal(glove.visible, false);
  }
}
// 오른손(좌투) 글러브는 왼손의 좌우 반전, 포수 미트는 더 큼
const gl = gloveMatrix(false, false);
const gr = gloveMatrix(true, false);
for (const p of [new THREE.Vector3(0.1, 0.05, -0.02), new THREE.Vector3(-0.08, 0.12, 0.1)]) {
  const a = p.clone().applyMatrix4(gl);
  const b = p.clone().applyMatrix4(gr);
  assert.ok(Math.hypot(a.x + b.x, a.y - b.y, a.z - b.z) < 1e-6, '좌우 대칭');
}
assert.ok(gloveMatrix(false, true).getMaxScaleOnAxis() > gl.getMaxScaleOnAxis());

// 국적별 모델
const bodyOf = (nationality: string, category = '외국인') => foreignBody({ id: 'f', nationality, category } as unknown as Player);
const expect: [string, Live3DBody | undefined][] = [['미국', 'foreign_w'], ['호주', 'foreign_w'], ['캐나다', 'foreign_w'], ['도미니카공화국', 'foreign_l'], ['베네수엘라', 'foreign_l'], ['쿠바', 'foreign_b'], ['일본', undefined], ['대만', undefined]];
for (const [nat, body] of expect) assert.equal(bodyOf(nat), body, nat);
assert.equal(bodyOf('미국', '국내'), undefined);

// ── 2. 구단·홈/원정·선수 연동 ──
const TEAMS: TeamId[] = ['LG', 'KT', 'SSG', 'NC', '두산', 'KIA', '롯데', '삼성', '한화', '키움'];
const someone = { id: 'x', name: '김선수', number: 7, throws: 'R', bats: 'R' } as const;
const urls = new Set<string>();
const designs = new Set<string>();
for (const t of TEAMS)
  for (const isHome of [true, false]) {
    const kit = resolveUniformKit({ team: teamLook(t), isHome, person: someone });
    urls.add(kit.textureUrl);
    assert.ok(fs.existsSync('public' + kit.textureUrl), kit.textureUrl);
    assert.deepEqual([kit.back!.name, kit.back!.number], ['김선수', 7]);
    assert.ok(hasUniformDesign(t) && kit.design.word?.text, `${t} 전용 디자인`);
    designs.add(JSON.stringify(kit.design));
    const same = resolveUniformKit({ team: teamLook(t), isHome, person: { ...someone, body: 'foreign_l' }, body: null });
    assert.deepEqual(same.design, kit.design, '외국인 모델도 같은 구단 유니폼');
    assert.ok(kit.logoUrls.length > 0 && kit.logoUrls.every((u) => u.startsWith('/')), `${t} 로고는 게임 내부 주소만`);
    assert.ok(kit.logoUrls.some((u) => fs.existsSync('public' + u.split('?')[0])), `${t} 로고 파일`);
  }
assert.equal(urls.size, 20);
assert.equal(designs.size, 20, '홈·원정 20벌이 모두 다름');
const expansion = resolveUniformKit({ team: { teamId: '신생', shortName: '웨이브', primary: '#0e8a6a', secondary: '#111111' }, isHome: false, person: someone });
assert.deepEqual([expansion.design.word!.text, expansion.design.shirt], ['웨이브', '#0e8a6a']);
const ump = resolveUniformKit({ team: null, isHome: true, person: null, umpire: true });
assert.deepEqual([ump.back, ump.logoUrls.length, ump.design.word], [null, 0, null]);
// 로스터 패치·에디터로 바꾼 로고가 소매에도 우선 적용
setActiveCustomTeamLogos({ LG: 'data:image/png;base64,AAAA' });
assert.equal(teamLogoUrls('LG')[0], 'data:image/png;base64,AAAA');
assert.equal(resolveUniformKit({ team: teamLook('LG'), isHome: true, person: someone }).customLogo, true);
assert.equal(resolveUniformKit({ team: teamLook('KT'), isHome: true, person: someone }).customLogo, false);
setActiveCustomTeamLogos(null);

// ── 3. 트레이드 후 새 구단 유니폼 ──
const career = createNewCareer({ teamId: '한화', gmName: '유니폼', seed: 11, skipPreGameEditor: true });
const before = new Map(Object.values(career.players).map((p) => [p.id, { team: p.teamId, look: resolveUniformKit({ team: teamLook(p.teamId), isHome: true, person: toPerson(p) }) }]));
const deals = runAiClubTradesInPlace(career, new SeededRng(5), { date: `${career.season}-06-10`, maxDeals: 3, tag: '유니폼' });
assert.ok(deals > 0, '트레이드 발생');
let moved = 0;
for (const p of Object.values(career.players)) {
  const was = before.get(p.id);
  if (!was || was.team === p.teamId || !TEAMS.includes(p.teamId as TeamId) || !TEAMS.includes(was.team as TeamId)) continue;
  moved++;
  const kit = resolveUniformKit({ team: teamLook(p.teamId), isHome: true, person: toPerson(p) });
  assert.notDeepEqual(kit.design, was.look.design, `${p.name} 유니폼 변경`);
  assert.notDeepEqual(kit.logoUrls, was.look.logoUrls, `${p.name} 로고 변경`);
  assert.deepEqual([kit.back!.name, kit.back!.number], [p.name, p.uniformNumber ?? null]);
}
assert.ok(moved >= 2, `이적 선수 ${moved}명`);

// ── 4. FA·트레이드로 소속이 바뀐 선수가 실제 경기 화면에서도 새 구단 유니폼을 입음 ──
career.phase = 'REGULAR_SEASON';
const prepared = prepareLiveUserGame(career)!;
const game = new LiveBaseballGame(prepared.input, career.playerTeamId, 3);
for (let i = 0; i < 80 && !game.isFinal; i++) {
  game.advance();
  const s = buildLive3DSnapshot(game, { stadiumName: prepared.ctx.stadiumName, date: prepared.ctx.date });
  const def = s.half === 'top' ? s.home : s.away;
  for (const person of Object.values(s.fielders)) {
    assert.equal(career.players[person.id].teamId, def.teamId, `${person.name} 현재 소속`);
    assert.equal(person.number, career.players[person.id].uniformNumber ?? null);
  }
}

console.log('modularUniform20261229.test: ALL PASSED');
