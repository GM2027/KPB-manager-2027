/**
 * 3D 중계 — 화면 후처리 (접촉 음영 AO · 배경 흐림 DoF · 발광 Bloom)
 *
 * 기본 렌더링(MSAA·톤매핑·전광판 색)은 그대로 두고, 다 그린 화면 위에 음영은 곱하고 빛 번짐은 더한다.
 * 화질이 낮거나 필요 없는 때는 아예 끼우지 않으므로 비용이 없다.
 */
import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const quadPass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, opt: Partial<THREE.ShaderMaterialParameters> = {}) =>
  new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...opt });

function createFx() {
  const rt = (depth = false) => {
    const t = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: depth, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    if (depth) {
      t.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
      t.texture.minFilter = t.texture.magFilter = THREE.NearestFilter;
    }
    return t;
  };
  const depth = rt(true);
  const ao = rt();
  const b1 = rt();
  const b2 = rt();
  const b3 = rt();
  const b4 = rt();
  let frame = new THREE.FramebufferTexture(4, 4);

  const aoMat = quadPass(
    /* glsl */ `
    varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uProj, uInv; uniform vec2 uPx;
    vec3 at(vec2 uv) { vec4 p = uInv * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
    void main() {
      vec3 p = at(vUv);
      float dist = -p.z;
      float fade = 1.0 - smoothstep(90.0, 170.0, dist);
      if (fade <= 0.0) { gl_FragColor = vec4(1.0); return; }
      vec3 dx = at(vUv + vec2(uPx.x, 0.0)) - p, dx2 = p - at(vUv - vec2(uPx.x, 0.0));
      vec3 dy = at(vUv + vec2(0.0, uPx.y)) - p, dy2 = p - at(vUv - vec2(0.0, uPx.y));
      vec3 n = normalize(cross(abs(dx.z) < abs(dx2.z) ? dx : dx2, abs(dy.z) < abs(dy2.z) ? dy : dy2));
      // 가까운 선수는 발밑, 먼 구조물은 넓게
      float R = clamp(dist * 0.012, 0.35, 1.6);
      float rs = R * uProj[1][1] / dist * 0.5;
      float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.283;
      float occ = 0.0;
      for (int i = 0; i < 10; i++) {
        float t = (float(i) + 0.5) / 10.0, a = turn + t * 15.08;
        vec3 v = at(vUv + vec2(cos(a) * uPx.x / uPx.y, sin(a)) * rs * t) - p;
        float l = length(v) + 1e-4;
        occ += max(0.0, dot(n, v) / l - 0.08) * (1.0 - smoothstep(R * 0.6, R * 1.6, l));
      }
      gl_FragColor = vec4(vec3(1.0 - min(0.65, occ * 0.17) * fade), 1.0);
    }`,
    { tDepth: { value: depth.depthTexture }, uProj: { value: new THREE.Matrix4() }, uInv: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() } }
  );
  const aoOut = quadPass(
    /* glsl */ `
    varying vec2 vUv; uniform sampler2D tAo; uniform vec2 uPx;
    void main() {
      float s = 0.0;
      for (int x = -1; x <= 2; x++) for (int y = -1; y <= 2; y++) s += texture2D(tAo, vUv + (vec2(x, y) - 0.5) * uPx).r;
      gl_FragColor = vec4(vec3(s / 16.0), 1.0);
    }`,
    { tAo: { value: ao.texture }, uPx: { value: new THREE.Vector2() } },
    { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }
  );
  // 배경 흐림: 초점 거리에서 벗어난 만큼 번짐 · 초점이 맞은 선수의 색이 배경으로 새지 않게 더 가까운 점은 덜 섞음
  const dof = quadPass(
    /* glsl */ `
    varying vec2 vUv; uniform sampler2D tMap, tDepth; uniform vec2 uNf, uPx; uniform float uFocus, uBlur;
    float depthAt(vec2 uv) { float d = texture2D(tDepth, uv).r; return uNf.x * uNf.y / (uNf.y - d * (uNf.y - uNf.x)); }
    float coc(float z) { return clamp(abs(1.0 - uFocus / z) * 1.5 - 0.22, 0.0, 1.0); }
    void main() {
      vec3 c = texture2D(tMap, vUv).rgb;
      float z = depthAt(vUv), r = coc(z) * uBlur;
      if (r < 0.03) { gl_FragColor = vec4(c, 1.0); return; }
      float w = 1.0;
      for (int i = 0; i < 20; i++) {
        float k = sqrt((float(i) + 0.5) / 20.0), a = float(i) * 2.39996;
        vec2 uv = vUv + vec2(cos(a), sin(a)) * k * r * uPx * 9.0;
        float zs = depthAt(uv), g = zs < z - 0.6 ? coc(zs) : 1.0;
        c += texture2D(tMap, uv).rgb * g;
        w += g;
      }
      gl_FragColor = vec4(c / w, 1.0);
    }`,
    { tMap: { value: frame as THREE.Texture }, tDepth: { value: depth.depthTexture }, uNf: { value: new THREE.Vector2() }, uPx: { value: new THREE.Vector2() }, uFocus: { value: 10 }, uBlur: { value: 0 } }
  );
  const bright = quadPass(
    /* glsl */ `
    varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uPx;
    vec3 pick(vec2 o) { vec3 c = texture2D(tMap, vUv + o * uPx).rgb; float m = max(c.r, max(c.g, c.b)); return c * smoothstep(0.86, 1.0, m); }
    void main() { gl_FragColor = vec4((pick(vec2(-1.0)) + pick(vec2(1.0)) + pick(vec2(1.0, -1.0)) + pick(vec2(-1.0, 1.0))) * 0.25, 1.0); }`,
    { tMap: { value: frame as THREE.Texture }, uPx: { value: new THREE.Vector2() } }
  );
  const blur = quadPass(
    /* glsl */ `
    varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uDir;
    void main() {
      vec3 c = texture2D(tMap, vUv).rgb * 0.227;
      c += (texture2D(tMap, vUv + uDir * 1.385).rgb + texture2D(tMap, vUv - uDir * 1.385).rgb) * 0.316;
      c += (texture2D(tMap, vUv + uDir * 3.231).rgb + texture2D(tMap, vUv - uDir * 3.231).rgb) * 0.0703;
      gl_FragColor = vec4(c, 1.0);
    }`,
    { tMap: { value: null }, uDir: { value: new THREE.Vector2() } }
  );
  const bloomOut = quadPass(
    /* glsl */ `
    varying vec2 vUv; uniform sampler2D tA, tB; uniform float uPower;
    void main() { gl_FragColor = vec4((texture2D(tA, vUv).rgb * 0.6 + texture2D(tB, vUv).rgb) * uPower, 0.0); }`,
    { tA: { value: b1.texture }, tB: { value: b3.texture }, uPower: { value: 0.22 } },
    { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }
  );

  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const stage = new THREE.Scene();
  stage.add(quad);
  stage.matrixWorldAutoUpdate = false;
  const depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  const draw = (gl: THREE.WebGLRenderer, m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => {
    quad.material = m;
    gl.setRenderTarget(to);
    gl.render(stage, cam);
  };
  let w = 0;
  let h = 0;
  const size = (gl: THREE.WebGLRenderer) => {
    const c = gl.domElement;
    if (c.width === w && c.height === h) return;
    w = c.width;
    h = c.height;
    const at = (t: THREE.WebGLRenderTarget, k: number) => t.setSize(Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k)));
    at(depth, 2);
    at(ao, 2);
    at(b1, 4);
    at(b2, 4);
    at(b3, 12);
    at(b4, 12);
    frame.dispose();
    frame = new THREE.FramebufferTexture(w, h);
    frame.minFilter = frame.magFilter = THREE.LinearFilter;
    bright.uniforms.tMap.value = frame;
    dof.uniforms.tMap.value = frame;
  };
  // 투명·잘라낸 재질은 깊이 그림에서 뺌 (그물·유리·그림판이 네모난 음영을 만들지 않게)
  const skipped: THREE.Object3D[] = [];
  const isSkip = (o: THREE.Object3D) => {
    const m = o as THREE.Mesh;
    if ((o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite) return true;
    if (!m.isMesh) return false;
    // 외부 경관과 수만 개의 좌석·관중은 음영을 다시 계산하지 않음 (다시 그리는 비용이 큼)
    if (/^Ext_/.test(o.name) || o.userData.crowd || ((m as THREE.InstancedMesh).isInstancedMesh && (m as THREE.InstancedMesh).count > 300)) return true;
    const mat = Array.isArray(m.material) ? m.material[0] : m.material;
    return mat.transparent || mat.alphaTest > 0 || !mat.depthWrite;
  };

  return {
    render(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, useAo: boolean, bloom: number, lens: { focus: number; blur: number } | null) {
      size(gl);
      gl.setRenderTarget(null);
      gl.render(scene, camera);
      const autoClear = gl.autoClear;
      const auto = gl.shadowMap.autoUpdate;
      const need = gl.shadowMap.needsUpdate;
      gl.shadowMap.autoUpdate = false;
      if (useAo || lens) {
        skipped.length = 0;
        scene.traverseVisible((o) => {
          if (isSkip(o)) skipped.push(o);
        });
        for (const o of skipped) o.visible = false;
        const bg = scene.background;
        scene.background = null;
        scene.overrideMaterial = depthMat;
        gl.setRenderTarget(depth);
        gl.clear();
        gl.render(scene, camera);
        scene.overrideMaterial = null;
        scene.background = bg;
        for (const o of skipped) o.visible = true;
        if (useAo) {
        aoMat.uniforms.uProj.value.copy(camera.projectionMatrix);
        aoMat.uniforms.uInv.value.copy(camera.projectionMatrixInverse);
        aoMat.uniforms.uPx.value.set(1 / depth.width, 1 / depth.height);
        aoOut.uniforms.uPx.value.set(1 / depth.width, 1 / depth.height);
        draw(gl, aoMat, ao);
        gl.autoClear = false;
        draw(gl, aoOut, null);
        }
      }
      if (lens) {
        gl.autoClear = false;
        gl.setRenderTarget(null);
        gl.copyFramebufferToTexture(frame);
        const u = dof.uniforms;
        u.uNf.value.set(camera.near, camera.far);
        // 화면 크기와 무관하게 같은 정도로 흐리게
        u.uPx.value.set(h / 900 / w, 1 / 900);
        u.uFocus.value = lens.focus;
        u.uBlur.value = lens.blur;
        draw(gl, dof, null);
      }
      if (bloom > 0) {
        gl.autoClear = false;
        gl.setRenderTarget(null);
        gl.copyFramebufferToTexture(frame);
        bright.uniforms.uPx.value.set(1.5 / w, 1.5 / h);
        draw(gl, bright, b1);
        const soft = (src: THREE.WebGLRenderTarget, tmp: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget) => {
          blur.uniforms.tMap.value = src.texture;
          blur.uniforms.uDir.value.set(1 / tmp.width, 0);
          draw(gl, blur, tmp);
          blur.uniforms.tMap.value = tmp.texture;
          blur.uniforms.uDir.value.set(0, 1 / dst.height);
          draw(gl, blur, dst);
        };
        soft(b1, b2, b1);
        soft(b1, b4, b3);
        soft(b3, b4, b3);
        bloomOut.uniforms.uPower.value = bloom;
        draw(gl, bloomOut, null);
      }
      gl.setRenderTarget(null);
      gl.autoClear = autoClear;
      gl.shadowMap.autoUpdate = auto;
      gl.shadowMap.needsUpdate = need && auto;
    },
    dispose() {
      for (const t of [depth, ao, b1, b2, b3, b4]) t.dispose();
      for (const m of [aoMat, aoOut, dof, bright, blur, bloomOut, depthMat]) m.dispose();
      frame.dispose();
      quad.geometry.dispose();
    },
  };
}

/** 후처리: ao = 접촉 음영, bloom = 빛 번짐 세기(0 = 끔) */
export const ScreenFx = ({ ao, bloom }: { ao: boolean; bloom: number }): null => {
  const { gl, scene, camera } = useThree();
  const fx = useMemo(createFx, []);
  useEffect(() => () => fx.dispose(), [fx]);
  // 배경 흐림은 클로즈업 카메라가 켜졌을 때만 (scene.userData.lens · 방송 카메라가 정함)
  useFrame(() => fx.render(gl, scene, camera as THREE.PerspectiveCamera, ao, bloom, scene.userData.lens ?? null), 1);
  return null;
};
