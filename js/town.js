import * as THREE from './three.js?v=20261223a';
import { Ribbons } from './ribbons.js?v=20261223a';
import { mergeGeo, M, rng } from './stage.js?v=20261223a';
import { warmX, coldX, ss, lerp, clamp } from './weather.js?v=20261223a';
// 町に立つ目線。向き：西=-x（正面）、北=-z、南=+z。空の雲は、天気モデルと同じ位置関係でシェーダーがえがく
const SKY = `
uniform sampler2D tex; uniform float uA,uB,uFlash,uTime,uDark; uniform vec3 uSun; varying vec3 vD;
float band(float a,float b,float c,float d,float v){return smoothstep(a,b,v)*(1.-smoothstep(c,d,v));}
void main(){
  vec3 d=normalize(vD); float up=max(d.y,0.); vec2 q=d.xz/max(d.y,.012); vec2 mv=vec2(uTime*.0009,-uTime*.0004);
  float haze=smoothstep(.0,.16,d.y);
  vec3 col=mix(vec3(.80,.90,.965),vec3(.22,.50,.83),pow(clamp(up*1.15,0.,1.),.55));
  float sd=max(dot(d,uSun),0.); vec3 sunCol=vec3(1.,.96,.86); float disc=smoothstep(.9988,.9993,sd), glow=pow(sd,90.)*.45+pow(sd,9.)*.14;
  float veil=0.; // 太陽をかくす量
  // 巻雲：高い所の、すじのような雲
  { vec2 p=q*8.5; float a=uA+p.x; vec2 w=p*.0065+mv*2.; float f=texture2D(tex,w*vec2(.9,1.)).r; vec2 s=vec2(p.x*.006+p.y*.0036+f*.16,p.y*.03-p.x*.016+f*.22);
    float n=texture2D(tex,s+mv*3.).r*.7+texture2D(tex,s*2.3).b*.3; float m=texture2D(tex,p*.0031+.3).r; float k=band(470.,650.,850.,985.,a)*smoothstep(.40,.74,n+(m-.5)*.75)*haze; col=mix(col,vec3(1.),k*.86); veil=max(veil,k*.25); }
  // 高層雲：空一面の灰色のベール。太陽がぼんやり見える
  { vec2 p=q*4.; float a=uA+p.x; float n=texture2D(tex,p*.009+mv*2.).r, e=texture2D(tex,p*vec2(.02,.055)+mv).r; float k=band(225.,335.,555.,680.,a+(n-.5)*90.);
    vec3 c=mix(vec3(.66,.71,.77),vec3(.83,.86,.90),e*.75+.22)+.05*glow; c=mix(c,vec3(.80,.84,.88),1.-haze); col=mix(col,c,k*.965); veil=max(veil,k*.82); }
  // 積雲：晴れ間のあるもこもこ雲
  { vec2 p=q*1.5; float a=uA+p.x,b=uB-p.x; float k=band(10.,60.,560.,640.,-a)*.62+band(120.,200.,330.,480.,b)*.5; if(k>.01){ vec2 s=p*.044+mv*6.; float n=texture2D(tex,s).g*.62+texture2D(tex,s*3.1).g*.26+texture2D(tex,s*.31).r*.42; float th=.90-k*.52; float o=smoothstep(th,th+.10,n)*smoothstep(.03,.11,d.y);
    vec2 l=s-normalize(uSun.xz)*.018; float nl=texture2D(tex,l).g*.62+texture2D(tex,l*3.1).g*.26+texture2D(tex,l*.31).r*.42; vec3 c=mix(vec3(.72,.77,.84),vec3(1.),clamp(.62+(n-nl)*3.2,0.,1.)); col=mix(col,c,o*.96); veil=max(veil,o*.6);} }
  // 積乱雲の壁：遠くの西から近づき、すぎると東へ遠ざかる（高さは見やすいように強調）
  for(int i=0;i<2;i++){ float side=i==0?-1.:1.; float D=i==0?-(uB+26.):uB-105.; float hx=d.x*side; if(D>0.&&D<175.&&hx>.02){ float s=max(D,2.5)/hx; vec2 p=vec2(d.z*s*.8+float(i)*37.,d.y*s/2.3);
      float big=texture2D(tex,vec2(p.x*.0042+.11,.37)).r, mid=texture2D(tex,vec2(p.x*.0125+.4,p.y*.012+.2)).g;
      vec2 u=vec2(p.x*.0125,p.y*.021); float n=texture2D(tex,u).g*.56+texture2D(tex,u*2.3+.2).g*.28+texture2D(tex,u*5.1).g*.17;
      float top=2.5+smoothstep(.28,.68,big)*11.+mid*3.5; float o=smoothstep(.0,.10,(top-p.y)*.13+(n-.60)*1.1); float anvT=12.6+big*1.5; float anv=smoothstep(anvT-1.7,anvT-.4,p.y)*(1.-smoothstep(anvT-.2,anvT+.5+n*.5,p.y))*smoothstep(.40,.56,texture2D(tex,vec2(p.x*.0042+.115,.37)).r+(n-.5)*.25); o=max(o,anv*.93);
      vec2 l=u+vec2(-.007*sign(uSun.z),.0125); float nl=texture2D(tex,l).g*.56+texture2D(tex,l*2.3+.2).g*.28+texture2D(tex,l*5.1).g*.17; float lit=clamp(.55+(n-nl)*2.9,0.,1.);
      float hy=clamp(p.y/11.,0.,1.); vec3 c=mix(mix(vec3(.30,.35,.44),vec3(.62,.68,.77),hy),mix(vec3(.55,.60,.68),vec3(1.),smoothstep(0.,.5,hy)),lit); c=mix(c,vec3(.24,.29,.37),(1.-smoothstep(0.,2.6,p.y))*.8);
      float far=smoothstep(175.,120.,D); c=mix(vec3(.78,.87,.95),c,mix(.3,1.,smoothstep(165.,45.,D))); c+=uFlash*.2*n; float dim=smoothstep(34.,3.,D); c=mix(c,c*vec3(.60,.64,.70),dim*.8); col=mix(col,c,o*far*smoothstep(.02,.12,hx)); veil=max(veil,o*far); } }
  // 低い一面の雲：乱層雲と、積乱雲の底
  { vec2 p=q*1.2; float a=uA+p.x,b=uB-p.x; float n=texture2D(tex,p*.05+mv*7.).r, m=texture2D(tex,p*.17+mv*9.).g; float kn=band(-45.,20.,285.,380.,a+(n-.5)*36.), kc=band(-24.,-4.,84.,112.,b+(n-.5)*14.);
    vec3 cn=mix(vec3(.43,.48,.545),vec3(.66,.705,.755),n*.85+m*.25); cn=mix(cn,vec3(.66,.71,.76),(1.-haze)*.8); vec3 cc=mix(vec3(.17,.205,.265),vec3(.42,.47,.545),n*.75+m*.35-.12); cc=mix(cc,vec3(.46,.52,.59),(1.-haze)*.75); cc+=uFlash*.25*(m+.3);
    col=mix(col,cn,kn); col=mix(col,cc,kc); veil=max(veil,max(kn,kc)); }
  col+=sunCol*glow*(1.-veil*.93); col=mix(col,vec3(1.,.985,.94),disc*(1.-smoothstep(.25,.78,veil))); col+=vec3(.9,.92,.95)*smoothstep(.9965,.9995,sd)*.28*smoothstep(.5,.8,veil)*(1.-smoothstep(.84,.97,veil));
  if(d.y<0.) col=mix(vec3(.62,.72,.70),col,smoothstep(-.12,0.,d.y));
  gl_FragColor=vec4(col,1.);
}`;
const hill = (x, z) => 7 * Math.exp(-((x - 13) ** 2 + (z * .8) ** 2) / 420);
export class Town {
  constructor(tex, stage) {
    const S = this.scene = new THREE.Scene(); this.stage = stage; this.camera = new THREE.PerspectiveCamera(58, 1, .1, 2400); this.yaw = 0; this.pitch = .13; this.time = 0; this.flash = 0; this.nextFlash = 3;
    this.eye = new THREE.Vector3(13, 9.6, 0); S.fog = new THREE.Fog('#cfe2f0', 90, 900);
    this.sky = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { tex: { value: tex }, uA: { value: 0 }, uB: { value: 0 }, uFlash: { value: 0 }, uTime: { value: 0 }, uDark: { value: 0 }, uSun: { value: new THREE.Vector3(-.5, .62, .6).normalize() } }, vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.); }', fragmentShader: SKY });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 24), this.sky); dome.renderOrder = -10; dome.frustumCulled = false; S.add(dome);
    this.hemi = new THREE.HemisphereLight('#dcecff', '#7c8f6a', 1.6); this.sun = new THREE.DirectionalLight('#fff1d8', 2.6); this.sun.position.set(-62, 70, 60); this.sun.castShadow = true; const c = this.sun.shadow.camera; c.left = -95; c.right = 75; c.top = 80; c.bottom = -80; c.far = 260; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .25; this.sun.target.position.set(-32, 0, 0); this.fill = new THREE.DirectionalLight('#eaf2ff', 1.1); this.fill.position.set(60, 34, 14); S.add(this.hemi, this.sun, this.sun.target, this.fill);
    this.build(S); this.rainSetup(S);
    this.rib = new Ribbons(34, 16, { width: .11, head: 2.7, step: 1 / 30, opacity: .8 }); S.add(this.rib.mesh); for (let i = 0; i < 34; i++) { this.rib.life[i] = 0; this.rib.col[i].set('#ffffff'); }
    this.lcloud = stage.label('town', '', 'cloudname'); this.lcb = stage.label('town', '{積乱雲|せきらんうん}', 'cloudname'); this.compass = [['{西|にし}', -1, 0], ['{北|きた}', 0, -1], ['{東|ひがし}', 1, 0], ['{南|みなみ}', 0, 1]].map(([h, x, z]) => stage.label('town', h, 'comp', [x * 300, 22, z * 300]));
  }
  build(S) {
    const r = rng(11), L = [], add = (g, c, m) => L.push([g, c, m]), box = (w, h, d, c, x, y, z, ry = 0) => add(new THREE.BoxGeometry(w, h, d), c, M(x, y + h / 2, z, ry));
    // 地面
    const gg = new THREE.PlaneGeometry(900, 900, 90, 90).rotateX(-Math.PI / 2), gp = gg.attributes.position, gc = new Float32Array(gp.count * 3), C1 = new THREE.Color('#8fbf6c'), C2 = new THREE.Color('#a9cc7c'), C3 = new THREE.Color('#d9cf97'), cc = new THREE.Color();
    // 近くを細かくするため、中心へよせる
    for (let i = 0; i < gp.count; i++) { let x = gp.getX(i) / 450, z = gp.getZ(i) / 450; x = Math.sign(x) * Math.pow(Math.abs(x), 1.9) * 450; z = Math.sign(z) * Math.pow(Math.abs(z), 1.9) * 450; gp.setXYZ(i, x, hill(x, z), z); cc.copy(C1).lerp(C2, r()); if (Math.abs(x) > 190 && r() > .5) cc.lerp(C3, .6); cc.toArray(gc, i * 3); }
    gg.setAttribute('color', new THREE.BufferAttribute(gc, 3)); gg.computeVertexNormals(); this.gmat = new THREE.MeshLambertMaterial({ vertexColors: true }); const ground = new THREE.Mesh(gg, this.gmat); ground.receiveShadow = true; S.add(ground);
    // 道
    const road = (x, z, w, d) => add(new THREE.BoxGeometry(w, .08, d), '#8b9199', M(x, .02, z)), line = (x, z, w, d) => add(new THREE.BoxGeometry(w, .09, d), '#f4f4ee', M(x, .025, z));
    road(-140, 0, 250, 8); for (const x of [-44, -96, -150]) road(x, 0, 7, 180); for (let x = -22; x > -250; x -= 7) if (![-44, -96, -150].some(q => Math.abs(q - x) < 7)) line(x, 0, 3, .22);
    for (const x of [-37.5, -51]) for (let i = -3; i <= 3; i++) line(x, i * 1.1, 2.6, .55); for (const z of [-5, 5]) add(new THREE.BoxGeometry(230, .16, 1.6), '#c9c6bb', M(-135, .03, z));
    // 川と橋（北側）
    add(new THREE.BoxGeometry(700, .06, 15), '#6fa9cc', M(-120, .03, -104)); for (const z of [-113, -95]) add(new THREE.BoxGeometry(700, 1.1, 3), '#9fb58a', M(-120, .3, z)); box(8, .8, 24, '#b9bec4', -44, 1, -104); for (const x of [-47.7, -40.3]) box(.3, 1.1, 24, '#e2674f', x, 1.8, -104);
    // 家
    const walls = ['#fbf5e9', '#f4e6cf', '#e9eef0', '#f7dfc8', '#ffffff', '#dfe8dc'], roofs = ['#5b6d84', '#8d5240', '#bf6a4a', '#4d7168', '#6a5c74', '#3f5f8c'];
    const house = (x, z, ry, k = 1) => {
      const w = 8 + r() * 2.5, d = 7 + r() * 1.6, h = r() > .3 ? 5.4 : 3.2, wc = walls[r() * 6 | 0], rc = roofs[r() * 6 | 0], b = M(x, 0, z, ry, 0, 0, k), p = (g, c, X, Y, Z, RY = 0, RX = 0, RZ = 0) => add(g, c, b.clone().multiply(M(X, Y, Z, RY, RX, RZ)));
      p(new THREE.BoxGeometry(w, h, d), wc, 0, h / 2, 0); p(new THREE.BoxGeometry(w + .1, .5, d + .1), '#a79f94', 0, .25, 0);
      const rh = 2.1, sh = new THREE.Shape([[-d / 2 - .8, 0], [d / 2 + .8, 0], [0, rh]].map(q => new THREE.Vector2(...q))), rg = new THREE.ExtrudeGeometry(sh, { depth: w + 1.2, bevelEnabled: false }); rg.translate(0, 0, -(w + 1.2) / 2); p(rg, rc, 0, h, 0, Math.PI / 2);
      const win = (X, Y, Z, W, H, RY) => { p(new THREE.BoxGeometry(W + .3, H + .3, .1), '#ffffff', X, Y, Z, RY); p(new THREE.BoxGeometry(W, H, .16), '#6d9cc0', X, Y, Z, RY); };
      for (const f of [1, -1]) { for (let i = -1; i <= 1; i += 2) { win(i * w * .25, 1.7, f * d / 2, 1.7, 1.25, 0); if (h > 4) win(i * w * .25, 4.2, f * d / 2, 1.5, 1.1, 0); } win(f * w / 2, h > 4 ? 4.2 : 1.9, 0, 1.6, 1.1, Math.PI / 2); }
      p(new THREE.BoxGeometry(1.1, 2.1, .2), '#8a5b3c', 0, 1.05, d / 2 + .05); p(new THREE.BoxGeometry(1.9, .14, 1.1), rc, 0, 2.4, d / 2 + .5); if (r() > .6) p(new THREE.BoxGeometry(.8, 1.6, .8), '#b7836b', w * .28, h + 1.7, -1);
    };
    for (let x = -26; x > -205; x -= 13.5) { if ([-44, -96, -150].some(q => Math.abs(q - x) < 7.5)) continue; for (const z of [-13, 13, -31, 31, -50, 50, -70, 70]) { if (z > 25 && z < 60 && x < -52 && x > -92) continue; if (r() < .17) continue; house(x + r() * 1.6, z + (r() - .5) * 2, z > 0 ? Math.PI : 0); } }
    for (let i = 0; i < 26; i++) { const a = -1.3 + r() * 2.6, R0 = 62 + r() * 110, x = 13 + Math.cos(a) * R0, z = Math.sin(a) * R0; if (z < -84) continue; house(x, z, r() * 3); }
    // 学校（南西）
    box(34, 11, 10, '#f3ede0', -73, 0, 46); box(34.6, .7, 10.6, '#cfc7b6', -73, 11, 46); box(8, 14.5, 10.6, '#f8f3e8', -73, 0, 46); add(new THREE.CylinderGeometry(1.5, 1.5, .3, 24), '#ffffff', M(-73, 12.6, 40.6, 0, Math.PI / 2)); add(new THREE.BoxGeometry(.16, 1.1, .1), '#24324a', M(-73, 13, 40.4)); add(new THREE.BoxGeometry(.8, .16, .1), '#24324a', M(-72.7, 12.6, 40.4));
    for (let f = 0; f < 3; f++) for (let i = 0; i < 9; i++) if (Math.abs(i - 4) > .5 || f > 0) for (const s of [-1, 1]) add(new THREE.BoxGeometry(2.7, 1.8, .16), '#7fa9c7', M(-73 + (i - 4) * 3.6, 2.4 + f * 3.4, 46 + s * (Math.abs(i - 4) < 1.2 ? 5.33 : 5.03))); add(new THREE.BoxGeometry(30, .1, 20), '#dcc79c', M(-73, .06, 26));
    // 電柱
    for (let x = -20; x > -200; x -= 26) { add(new THREE.CylinderGeometry(.16, .22, 10, 8), '#9c9a94', M(x, 5, 6.6)); add(new THREE.BoxGeometry(.16, .16, 2.4), '#77736c', M(x, 9.2, 6.6)); } for (const z of [5.7, 7.5]) for (const y of [9.35]) add(new THREE.BoxGeometry(190, .05, .05), '#4b4f55', M(-112, y, z));
    // 手すり（丘の公園）
    for (let z = -13; z <= 13; z += 2.6) add(new THREE.BoxGeometry(.18, 1.2, .18), '#c08a55', M(3.4, hill(3.4, z) + .55, z)); for (let z = -11.7; z <= 11.7; z += 2.6) for (const h of [.6, 1.05]) add(new THREE.BoxGeometry(.12, .14, 2.62), '#d19a62', M(3.4, (hill(3.4, z - 1.3) + hill(3.4, z + 1.3)) / 2 + h, z, 0, -Math.atan2(hill(3.4, z + 1.3) - hill(3.4, z - 1.3), 2.6)));
    this.tmat = new THREE.MeshLambertMaterial({ vertexColors: true }); const town = new THREE.Mesh(mergeGeo(L), this.tmat); town.castShadow = town.receiveShadow = true; S.add(town);
    // 山
    const ridge = (R1, hmin, hv, col, o) => { const n = 220, p = [], ix = [], H = i => { const a = i / n * Math.PI * 2; return hmin + hv * (.5 + .27 * Math.sin(a * 5 + o) + .17 * Math.sin(a * 11 + o * 2.3) + .1 * Math.sin(a * 23 + o * 5) + .05 * Math.sin(a * 47 + o)); }; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), h = H(i % n); p.push(x * R1, -6, z * R1, x * (R1 + 70), h * .62, z * (R1 + 70), x * (R1 + 170), h, z * (R1 + 170)); if (i < n) for (let k = 0; k < 2; k++) { const q = i * 3 + k; ix.push(q, q + 1, q + 3, q + 1, q + 4, q + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); S.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: col, side: THREE.DoubleSide }))); };
    ridge(430, 22, 46, '#7fa873', 1.2); ridge(620, 55, 84, '#7c9fa0', 4.1);
    // 木（風でゆれる）
    const tl = [], blob = (y, s, c) => { const g = new THREE.SphereGeometry(s, 18, 12); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + .13 * Math.sin(p.getX(i) * 4.1 + y) * Math.cos(p.getZ(i) * 3.7) + .06 * Math.sin(p.getY(i) * 7); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } g.computeVertexNormals(); tl.push([g, c, M(0, y, 0)]); };
    tl.push([new THREE.CylinderGeometry(.16, .28, 2.2, 7), '#7d5a3c', M(0, 1.1, 0)]); blob(3.1, 1.5, '#5d9a52'); { const g = new THREE.IcosahedronGeometry(1.1, 2); tl.push([g, '#6cab5c', M(.7, 3.9, .4)]); tl.push([new THREE.IcosahedronGeometry(1, 2), '#549049', M(-.75, 3.5, -.5)]); }
    this.uW = { value: new THREE.Vector2() }; this.uT = { value: 0 }; const sway = m => { m.onBeforeCompile = s => { s.uniforms.uW = this.uW; s.uniforms.uT = this.uT; s.vertexShader = 'uniform vec2 uW; uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 ip=instanceMatrix*vec4(0.,0.,0.,1.); float hh=max(0.,position.y-1.2); float w=hh*hh*.0042; float ph=ip.x*.35+ip.z*.27; vec2 sw=uW*w*(1.+.55*sin(uT*2.1+ph)+.3*sin(uT*5.3+ph*2.)); transformed.xz+=(vec4(sw.x,0.,sw.y,0.)*instanceMatrix).xz;`); }; return m; };
    this.trmat = sway(new THREE.MeshLambertMaterial({ vertexColors: true })); const spots = []; for (const z of [-7.4, 9.4]) for (let x = -28; x > -200; x -= 9.5) if (![-44, -96, -150].some(q => Math.abs(q - x) < 5)) spots.push([x, z, .72 + r() * .3]);
    for (let i = 0; i < 90; i++) { const a = r() * 6.283, d = 24 + r() * 190, x = 13 + Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(z) < 11 && x < 0 || (x < -18 && x > -212 && Math.abs(z) < 82) || Math.abs(z + 104) < 12) continue; spots.push([x, z, .9 + r() * .8]); } for (let x = -200; x < 100; x += 8) spots.push([x + r() * 4, -88 + r() * 3, .8 + r() * .4]); spots.push([1, 15.5, 1.15], [0, -17, 1.3], [-4, 19.5, .9], [8, 22, 1.3], [24, -12, 1.5], [27, 11, 1.4], [30, -3, 1.2]);
    const trees = new THREE.InstancedMesh(mergeGeo(tl), this.trmat, spots.length); spots.forEach(([x, z, s], i) => trees.setMatrixAt(i, M(x, hill(x, z) - .1, z, r() * 6, 0, 0, s))); trees.castShadow = true; trees.frustumCulled = false; S.add(trees);
    // 吹き流し：風の来る向きと強さがわかる
    const px = -.5, pz = -7.2, py = hill(px, pz); const pole = new THREE.Mesh(mergeGeo([[new THREE.CylinderGeometry(.07, .1, 6.4, 8), '#f2f3f5', M(0, 3.2, 0)], [new THREE.SphereGeometry(.16, 12, 8), '#f0b93a', M(0, 6.5, 0)]]), new THREE.MeshLambertMaterial({ vertexColors: true })); pole.position.set(px, py, pz); pole.castShadow = true; S.add(pole);
    this.sock = new THREE.Group(); this.sock.position.set(px, py + 6.1, pz); this.seg = []; let par = this.sock; for (let i = 0; i < 7; i++) { const g = new THREE.Group(); if (i) g.position.x = .52; const r0 = .42 - i * .032, m = new THREE.Mesh(new THREE.CylinderGeometry(r0 - .032, r0, .54, 18, 1, true).rotateZ(-Math.PI / 2).translate(.26, 0, 0), new THREE.MeshLambertMaterial({ color: i % 2 ? '#ffffff' : '#ef5a3c', side: THREE.DoubleSide })); m.castShadow = true; g.add(m); par.add(g); par = g; this.seg.push(g); } S.add(this.sock);
    // 人：雨でかさをさし、寒いと上着を着る
    const P = this.person = new THREE.Group(), hx = 4.5, hz = 3.6; P.position.set(hx, hill(hx, hz) - .05, hz); P.rotation.y = -.25; P.scale.setScalar(1.12); const mat = c => new THREE.MeshLambertMaterial({ color: c }), mk = (g, c, x, y, z, rx = 0, rz = 0) => { const m = new THREE.Mesh(g, mat(c)); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.castShadow = true; P.add(m); return m; };
    // 人は西(-x)を見ている
    for (const z of [-.13, .13]) { mk(new THREE.CapsuleGeometry(.09, .5, 4, 10), '#2f4468', 0, .42, z); mk(new THREE.BoxGeometry(.3, .11, .17), '#f3f3f3', -.04, .06, z); }
    this.shirt = [mk(new THREE.CapsuleGeometry(.23, .36, 6, 16), '#ffffff', 0, .98, 0), mk(new THREE.CapsuleGeometry(.075, .2, 4, 10), '#ffffff', 0, 1.1, .3, .35), mk(new THREE.CapsuleGeometry(.075, .2, 4, 10), '#ffffff', 0, 1.1, -.3, -.35)];
    mk(new THREE.CapsuleGeometry(.055, .36, 4, 10), '#f2c6a0', 0, .92, .36, .12); this.armR = mk(new THREE.CapsuleGeometry(.055, .36, 4, 10), '#f2c6a0', 0, .92, -.36, -.12);
    this.coat = [mk(new THREE.CapsuleGeometry(.265, .4, 6, 16), '#e8a13a', 0, .96, 0), mk(new THREE.CapsuleGeometry(.095, .42, 4, 10), '#e8a13a', 0, 1, .33, .2), mk(new THREE.CapsuleGeometry(.095, .42, 4, 10), '#e8a13a', 0, 1, -.33, -.2), mk(new THREE.TorusGeometry(.17, .075, 8, 20), '#d6503f', 0, 1.36, 0, Math.PI / 2)];
    mk(new THREE.SphereGeometry(.25, 24, 18), '#f6cfa9', 0, 1.62, 0); mk(new THREE.SphereGeometry(.275, 24, 18, 0, 6.3, 0, 1.75), '#3a2b22', .03, 1.655, 0, 0, -.28); mk(new THREE.SphereGeometry(.05, 8, 6), '#f6cfa9', 0, 1.6, .25); mk(new THREE.SphereGeometry(.05, 8, 6), '#f6cfa9', 0, 1.6, -.25);
    const U = this.umb = new THREE.Group(); const can = new THREE.Mesh(new THREE.SphereGeometry(1.0, 8, 5, 0, Math.PI * 2, 0, 1.05), new THREE.MeshLambertMaterial({ color: '#ffd23f', side: THREE.DoubleSide, flatShading: true })); can.scale.y = .75; can.castShadow = true; const st = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, 1.5, 6), mat('#5b6472')); st.position.y = -.05; U.add(can, st); U.position.set(-.05, 1.62, -.34); U.rotation.z = -.08; P.add(U); S.add(P);
  }
  rainSetup(S) {
    const N = 2600, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const r = rng(5), o = new Float32Array(N * 4); for (let i = 0; i < o.length; i++) o[i] = r(); g.setAttribute('o', new THREE.InstancedBufferAttribute(o, 4)); this.rn = N;
    this.rmat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, eye: { value: this.eye }, w: { value: new THREE.Vector2() }, len: { value: .5 }, wid: { value: .012 }, al: { value: .4 } }, vertexShader: `attribute vec4 o; uniform float t,len,wid; uniform vec3 eye; uniform vec2 w; varying float a; void main(){ float H=17.; float sp=17.+o.w*5.; float y=mod(o.y*H-t*sp,H); vec3 v=normalize(vec3(w.x,-sp*.55,w.y)); vec3 c=vec3((o.x-.5)*44.-6.,y-7.+eye.y-2.,(o.z-.5)*44.); c.xz+=v.xz/-v.y*(H-y)*1.; c.xz=mod(c.xz+vec2(28.,22.),44.)-vec2(28.,22.); c.x+=eye.x; vec3 s=normalize(cross(v,cameraPosition-c)); float D=distance(c,cameraPosition); vec3 p=c+s*position.x*wid*(.6+D*.09)-v*position.y*len; a=smoothstep(1.2,3.,D)*(1.-smoothstep(16.,24.,D)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, fragmentShader: 'uniform float al; varying float a; void main(){ gl_FragColor=vec4(.86,.92,.98,al*a); }' });
    this.rmesh = new THREE.Mesh(g, this.rmat); this.rmesh.frustumCulled = false; this.rmesh.renderOrder = 6; S.add(this.rmesh); this.rgeo = g;
  }
  enter() { this.rib.life.fill(0); }
  drag(dx, dy) { const f = this.camera.fov / this.stage.h * Math.PI / 180; this.yaw += dx * f; this.pitch = clamp(this.pitch + dy * f, -.25, 1.15); this.touched = true; }
  fit(w, h) { this.camera.fov = w / h > 1 ? 58 : 66; }
  look(yaw, pitch) { this.goal = [yaw, pitch]; }
  update(dt, S) {
    const s = S.w, c = s.c, t = this.time += dt; if (this.goal) { const k = 1 - Math.exp(-dt * 3); this.yaw = lerp(this.yaw, this.goal[0], k); this.pitch = lerp(this.pitch, this.goal[1], k); if (Math.abs(this.yaw - this.goal[0]) + Math.abs(this.pitch - this.goal[1]) < .003) this.goal = null; }
    const cam = this.camera; cam.position.copy(this.eye); cam.rotation.set(0, 0, 0); cam.rotation.order = 'YXZ'; cam.rotation.y = Math.PI / 2 + this.yaw; cam.rotation.x = this.pitch;
    const U = this.sky.uniforms; U.uA.value = -warmX(S.t); U.uB.value = coldX(S.t); U.uTime.value = t; const heavy = c.cb;
    // いなびかり（まぶしくしすぎない。4秒以上あける）
    this.flash = Math.max(0, this.flash - dt * 2.2); if (heavy > .5 && !S.calm) { this.nextFlash -= dt; if (this.nextFlash < 0) { this.flash = 1; this.nextFlash = 4.5 + Math.random() * 3; S.thunder?.(); } } U.uFlash.value = this.flash;
    const veil = Math.max(c.ci * .15, c.as * .8, c.ns, c.cu * .25, heavy), dark = Math.max(c.as * .28, c.ns * .58, heavy);
    this.sun.intensity = 2.9 * (1 - veil * .97); this.hemi.intensity = lerp(1.75, 1.02, dark) + this.flash * .25; this.fill.intensity = lerp(1.15, .5, dark); this.hemi.color.set('#dcecff').lerp(tmp.set('#a9b8c8'), dark); this.sun.castShadow = this.sun.intensity > .4;
    const fog = this.scene.fog; fog.color.set('#c9def0').lerp(tmp.set('#c6d0da'), c.as).lerp(tmp.set('#a3b0bd'), c.ns).lerp(tmp.set('#76848f'), heavy); fog.near = lerp(130, 20, Math.max(c.ns * .7, heavy)); fog.far = lerp(1500, lerp(520, 210, heavy), Math.max(c.ns, heavy));
    const wet = clamp(s.rain / 2 + (S.t > 16 && S.t < 23.5 ? .5 : 0) + (S.t > 35 && S.t < 38.5 ? 1 : 0)); this.wet = lerp(this.wet ?? 0, wet, 1 - Math.exp(-dt * 2)); const k = 1 - this.wet * .3; this.gmat.color.setRGB(k, k, k * 1.02); this.tmat.color.setRGB(k + .04, k + .05, k + .09);
    // 風：x=東, z=南
    const wx = s.u, wz = -s.v, sp = Math.hypot(wx, wz) || 1; this.uT.value = t; this.uW.value.set(wx * 1.5, wz * 1.5); this.sockA ??= Math.atan2(-wz, wx); let da = Math.atan2(-wz, wx) - this.sockA; da = Math.atan2(Math.sin(da), Math.cos(da)); this.sockA += da * (1 - Math.exp(-dt * 2.5)); this.sock.rotation.y = this.sockA + Math.sin(t * 1.7) * .06;
    const lift = clamp((s.force - .3) / 4.2), droop = -(1 - lift) * 1.35; this.seg.forEach((g, i) => { g.rotation.z = (i === 0 ? droop * .62 : droop * .1) + Math.sin(t * (3 + s.force) - i * .8) * .05; g.rotation.y = Math.sin(t * (2.4 + s.force) - i * .7) * .05; });
    const cold = s.temp < 15.5; this.coat.forEach(m => m.visible = cold); const rain = s.rain > .25; this.umb.visible = rain; this.armR.rotation.x = rain ? -2.5 : -.12; this.armR.position.y = rain ? 1.25 : .92;
    const heavyR = s.rain > 6; this.rgeo.instanceCount = rain ? (heavyR ? this.rn : 620) : 0; const R = this.rmat.uniforms; R.t.value = t; R.w.value.set(wx * .55, wz * .55); R.len.value = heavyR ? 1.15 : .5; R.wid.value = heavyR ? .016 : .011; R.al.value = heavyR ? .5 : .42;
    this.wind(dt, wx, wz, sp, s.force); this.names(s, S);
  }
  wind(dt, wx, wz, sp, force) {
    const rb = this.rib; rb.tick(dt); const v = 3 + force * 2.6, ux = wx / sp, uz = wz / sp; if (this.camera.fov !== 0) for (let i = 0; i < rb.n; i++) {
      rb.life[i] -= dt; if (rb.life[i] <= 0) { const L = 2 + Math.random() * 2.2, x = -4 - Math.random() * 26, z = (Math.random() - .5) * 40, y = 2.5 + Math.random() * 10; rb.life[i] = rb.L0?.[i] ? L : Math.random() * L; (rb.L0 ??= [])[i] = L; rb.reset(i, x - ux * v * L / 2, y, z - uz * v * L / 2); }
      const L = rb.L0[i], a = 1 - rb.life[i] / L; rb.get(i, tv); rb.move(i, tv.x + ux * v * dt, tv.y + Math.sin(this.time * 1.6 + i) * .35 * dt, tv.z + uz * v * dt); rb.fade[i] = Math.sin(Math.min(1, a) * Math.PI) * (.35 + force * .09) * clamp((Math.hypot(tv.x - this.eye.x, tv.y - this.eye.y, tv.z) - 8) / 8);
    } rb.draw(this.camera);
  }
  names(s, S) { // いま見えている雲の名前を、空にしめす
    const D = -coldX(S.t); this.lcb.on = D > 45 && D < 150 && !S.hideNames && s.kind !== 'cb'; this.lcb.p.set(this.eye.x - 50, this.eye.y + 50 * clamp(16 / D, .1, .6), this.eye.z - 14);
    const l = this.lcloud; l.on = s.kind !== 'none' && !S.hideNames && !(D > 45 && D < 80 && s.kind === 'cu'); if (!l.on) return; const N = { ci: '{巻雲|けんうん}', as: '{高層雲|こうそううん}', ns: '{乱層雲|らんそううん}', cb: '{積乱雲|せきらんうん}', cu: '{積雲|せきうん}' }; this.stage.set(l, N[s.kind]);
    const a = Math.PI / 2 + this.yaw, e = clamp(this.pitch + .33, .42, 1.2); l.p.set(this.eye.x - Math.sin(a) * Math.cos(e) * 50, this.eye.y + Math.sin(e) * 50, this.eye.z - Math.cos(a) * Math.cos(e) * 50);
  }
}
const tmp = new THREE.Color(), tv = new THREE.Vector3();
