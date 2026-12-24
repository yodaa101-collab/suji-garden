import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { picture } from './garden.js';
import { random } from './puzzles/shared.js';

export const stones = Array.from({ length: 34 }, (_, i) => ({
  x: -6 + 2.9 * Math.sin(i * .22 - .6), z: 9.8 - i * .60
}));
const models = ['painted_wooden_bench', 'tree_stump_01', 'fern_02', 'rock_moss_set_01'];
const ground = ['grass_ground', 'grassy_cobblestone', 'farm_soil'];

export async function loadGarden(kinds, bar) {
  const manager = new T.LoadingManager();
  manager.onProgress = (_, n, total) => { bar.value = .93 * n / total; };
  const loader = new T.TextureLoader(manager);
  const gltf = new GLTFLoader(manager);
  const maps = {};
  async function texture(key, url, color = true) {
    const map = maps[key] = await loader.loadAsync(url);
    if (color) map.colorSpace = T.SRGBColorSpace;
    return map;
  }
  const [sky, objects] = await Promise.all([
    new HDRLoader(manager).loadAsync('./assets/3d/sky/kloofendal_48d_partly_cloudy_puresky_2k.hdr'),
    Promise.all(models.map(name => gltf.loadAsync('./assets/3d/garden/' + name + '.glb'))),
    ...[...kinds, 'weed'].map(k => texture(k, picture(k))),
    ...ground.flatMap(name => ['diff','nor_gl','rough'].map(async channel => {
      const key = name + '_' + channel;
      const map = await texture(key, './assets/3d/textures/' + name + '/' + key + '_1k.jpg', channel === 'diff');
      map.wrapS = map.wrapT = T.RepeatWrapping;
      map.anisotropy = 4;
    })),
  ]);
  return { sky, objects, maps };
}

function surface(maps, name, tint, tiling) {
  const map = maps[name+'_diff'], normalMap = maps[name+'_nor_gl'], roughnessMap = maps[name+'_rough'];
  for (const m of [map, normalMap, roughnessMap]) m.repeat.set(...tiling);
  return new T.MeshStandardMaterial({map, normalMap, normalScale: new T.Vector2(.45,.45), roughnessMap, color:tint});
}

// Integrate the original linear HDR sky for diffuse light. A small sample grid
// avoids a large, transient specular environment convolution on tablets.
function skylight(scene, sky) {
  const {data,width,height} = sky.image;
  const color = new T.Color(0,0,0);
  for (let y = height/2; y < height; y += 12) {
    const weight = Math.sin(y * Math.PI / height);
    for (let x = 0; x < width; x += 12) {
      const i = (x + width*y)*4;
      color.r += weight * T.DataUtils.fromHalfFloat(data[i]);
      color.g += weight * T.DataUtils.fromHalfFloat(data[i+1]);
      color.b += weight * T.DataUtils.fromHalfFloat(data[i+2]);
    }
  }
  color.multiplyScalar(1 / Math.max(.01, color.g));
  const fill = new T.HemisphereLight(color, 0x9a9a69, 2.05);
  const sun = new T.DirectionalLight(0xfff2d9, 1.8);
  sun.position.set(-10,17,7);
  scene.add(fill, sun);
  const golden = { value:0 };
  const dome = new T.Mesh(new T.SphereGeometry(98,40,20), new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false, uniforms:{ sky:{value:sky}, golden },
    vertexShader:`varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D sky; uniform float golden; varying vec3 dir;
      void main(){
        vec3 v=normalize(dir);
        vec2 st=vec2(atan(v.z,v.x)*.159155+.5, .55+(v.y+.71)*.45);
        vec3 c=texture2D(sky,st).rgb;
        c=1.-exp(-c*1.95);
        c=mix(c,vec3(1.,.56,.24),golden*.55*(1.-v.y));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }));
  dome.renderOrder = -10;
  scene.add(dome);
  return { fill,sun,dome,golden };
}

function plantGrass(scene, draw) {
  const geom = new T.BufferGeometry();
  const vertices = [];
  for (let n=0; n<4; n++) {
    const x = draw()*.3, z = draw()*.3;
    vertices.push(x-.016,0,z, x+.016,0,z+.02, x+.08, .07+draw()*.13, z+.04);
  }
  geom.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  const wind = { value:0 }, feet={value:new Float32Array(8).fill(100)};
  const grass = new T.InstancedMesh(geom,new T.ShaderMaterial({
    side:T.DoubleSide, uniforms:{wind,feet},
    vertexShader:`uniform float wind; uniform vec2 feet[4]; varying vec3 shade;
      void main(){
        vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
        float f=1.-smoothstep(9.,28.,distance(cameraPosition,p));
        p.x+=p.y*sin(wind+p.x*1.7+p.z)*.35;
        shade=mix(vec3(.055,.105,.013),vec3(.32,.44,.09),position.y*5.)*(.8+.2*cos(p.z));
        for(int i=0;i<4;i++){
          vec2 d=p.xz-feet[i];
          float push=1.-smoothstep(.08,1.15,dot(d,d));
          p.xz+=d*push*p.y*3.;
          p.y*=1.-.7*push;
        }
        p.y=p.y*f-.012;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 shade;void main(){gl_FragColor=vec4(shade,1.);
      #include <colorspace_fragment>
    }`
  }),11500);
  const o = new T.Object3D();
  for (let i=0; i<grass.count; i++) {
    o.position.set(draw()*30-15,0,draw()*20-10);
    o.rotation.y=draw()*6.28;
    o.updateMatrix();
    grass.setMatrixAt(i,o.matrix);
  }
  scene.add(grass);
  return { grass, wind, feet };
}

export function landscape(scene, { sky,objects,maps }) {
  const draw = random(335);
  const light = skylight(scene,sky);
  scene.fog = new T.Fog(0xd5e2d9,32,75);
  const lawn = new T.PlaneGeometry(128,128,160,160).rotateX(-Math.PI/2);
  const colors=[],sunlit=[];
  for (let i=0; i<lawn.attributes.position.count; i++) {
    const x=lawn.attributes.position.getX(i), z=lawn.attributes.position.getZ(i);
    // World-space patches and stripes survive mipmapping in the overview.
    const patch=.14*Math.sin(.46*x+Math.sin(.51*z))+.09*Math.cos(.65*z-.29*x);
    const stripe=.105*Math.sin(1.32*x+.38*z);
    const shade=1.13+patch+stripe+.065*draw();
    colors.push(.57*shade+patch*.22,shade,.64*shade);
    const beam=.5+.5*Math.cos(.93*x+.46*z+Math.sin(z*.85));
    const light=.69+.74*beam**3+.42*Math.max(0,Math.sin(3.5*x+z)*Math.cos(z*2.4-x));
    sunlit.push(.64*light*shade,.96*light*shade,.49*light*shade);
  }
  const lighting=[colors,sunlit].map(data=>new T.Float32BufferAttribute(data,3));
  lawn.setAttribute('color',lighting[0]);
  const turf=surface(maps,ground[0],0xe2ffdc,[35,35]);
  turf.vertexColors=true;
  scene.add(new T.Mesh(lawn,turf));
  const path=new T.InstancedMesh(new T.CircleGeometry(1,16).rotateX(-Math.PI/2),
    surface(maps,ground[1],0xffffff,[.8,.5]),stones.length);
  const obj=new T.Object3D();
  for (let i=0;i<stones.length;i++) {
    obj.position.set(stones[i].x,.024+i*.00015,stones[i].z);
    obj.scale.set(1.13,1,.54);
    obj.rotation.y=Math.cos(i*.22-.6)*.65;
    obj.updateMatrix();
    path.setMatrixAt(i,obj.matrix);
  }
  scene.add(path);
  const soil=surface(maps,ground[2],0xc6af96,[1,1]);
  const patch=new T.CircleGeometry(1,24).rotateX(-Math.PI/2);
  const beds=new T.InstancedMesh(patch,soil,128);
  beds.frustumCulled=false;
  scene.add(beds);
  const decor=new T.Group();
  scene.add(decor);
  const {ferns,rock}=addModels(decor, objects, obj, draw);
  scene.add(ferns);
  const upright=new T.PlaneGeometry(1,1).translate(0,.5,0);
  const grove=addTrees(scene, maps, obj, draw, upright);
  const hedge=addHedge(scene, maps, obj, draw);
  addFlowers(decor, maps, obj, draw, upright);
  return { ...light, ...plantGrass(scene,draw), beds,path,turf,decor,grove,hedge,ferns,rock,lawn,lighting };
}

function addModels(scene, objects, obj, draw) {
  function scatter(index, count, size, at) {
    const root=objects[index].scene;
    root.updateMatrixWorld();
    let mesh;
    root.traverse(n=>{if(n.isMesh) mesh=n;});
    const geo=mesh.geometry.applyMatrix4(mesh.matrixWorld);
    geo.computeBoundingBox();
    const box=geo.boundingBox;
    const center=box.getCenter(new T.Vector3());
    geo.translate(-center.x,-box.min.y,-center.z);
    const unit=size/Math.max(...box.getSize(new T.Vector3()).toArray());
    const group=new T.InstancedMesh(geo,new T.MeshLambertMaterial({ map:mesh.material.map, side:T.DoubleSide }),count);
    for(let i=0;i<count;i++){
      const [x,z,angle=draw()*6.28]=at(i);
      obj.position.set(x,.005,z);
      obj.rotation.y=angle;
      obj.scale.setScalar(unit*(count===1?1:.84+draw()*.32));
      obj.updateMatrix();
      group.setMatrixAt(i,obj.matrix);
    }
    scene.add(group);
    return group;
  }
  scatter(0,1,3.6,()=>[6.9,-9,.18]);
  scatter(1,1,1.7,()=>[-11,-8.6,1]);
  const ferns=scatter(2,56,2.15,i=>{
    const side=i%4, t=Math.floor(i/4)/13*2-1;
    const x=side<2?t*15.3:(side===2?-15.8:15.8), z=side<2?(side?-10.8:10.8):t*10;
    return [x+(draw()-.5)*1.2,z+(draw()-.5)*.8];
  });
  const rock=scatter(3,5,1.65,i=>[-14+i*7,-11.4+draw()]);
  return {ferns,rock};
}

// Face the camera around the vertical axis, including on the side borders.
function faceCamera(shader){
  shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
    mat4 world=modelMatrix*instanceMatrix;
    vec3 anchor=world[3].xyz;
    vec3 right=normalize(cross(vec3(0.,1.,0.),cameraPosition-anchor));
    vec3 point=anchor+right*transformed.x*length(world[0].xyz);
    point.y+=transformed.y*world[1].y;
    vec4 mvPosition=viewMatrix*vec4(point,1.);
    gl_Position=projectionMatrix*mvPosition;
  `);
}

function addTrees(scene, maps, obj, draw, upright) {
  // Rows beyond the four borders extend across the corners. Fade the near
  // row out of the way when looking in from outside the garden.
  const wood=new T.MeshBasicMaterial({map:maps.tree,alphaTest:.38,side:T.DoubleSide});
  wood.onBeforeCompile=shader=>{
    faceCamera(shader);
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      vec2 root=(modelMatrix*instanceMatrix)[3].xz;
      float back=dot(root,cameraPosition.xz-root);
      transformed.y-=smoothstep(-105.,0.,back)*1.1;
    `);
  };
  const grove=new T.InstancedMesh(upright,wood,4*3*16);
  const objColor=new T.Color();
  for(let i=0;i<grove.count;i++){
    const side=i%4, row=Math.floor(i/64);
    const along=(Math.floor(i/4)%16-7.5)*5.4+(draw()-.5)*4;
    const outward=(side<2?17:22)+row*9+draw()*5;
    const h=6+draw()*6+row*2;
    obj.position.set(side<2?along:(side===2?-outward:outward),0,
      side<2?(side?-outward:outward):along);
    obj.scale.set(h*(.57+draw()*.27),h,1);
    obj.rotation.y=0;
    obj.updateMatrix();
    grove.setMatrixAt(i,obj.matrix);
    grove.setColorAt(i,objColor.setScalar(.48+draw()*.45));
  }
  scene.add(grove);
  return grove;
}

function addHedge(scene, maps, obj, draw) {
  const objColor=new T.Color();
  // Only leafy canopy UVs are used for the low, continuous hedge.
  const foliage=new T.PlaneGeometry(1,1,1,2).translate(0,.5,0), {uv,position}=foliage.attributes;
  for(let i=0;i<uv.count;i++){
    position.setY(i,[0,.19,1][2*uv.getY(i)]);
    uv.setY(i,[.63,.37,.98][2*uv.getY(i)]);
  }
  const leaves=new T.MeshBasicMaterial({map:maps.tree,alphaTest:.38,side:T.DoubleSide});
  leaves.onBeforeCompile=faceCamera;
  const hedge=new T.InstancedMesh(foliage,leaves,240);
  for(let i=0;i<hedge.count;i++){
    const side=i%4,t=Math.floor(i/4)%40/39*2-1;
    const front=side===0, outer=i>=160;
    const outward=(side<2?11.7:16.4)+.84*Math.sin(t*7+side)+draw()*1.8+(outer?4+draw()*5:0);
    const along=outer?t*32:t*(side<2?17:12);
    obj.position.set(side<2?along:(side===2?-outward:outward),0,
      side<2?(side?-outward:outward):along);
    const h=front ? .8+draw()*.65 : outer ? 1.5+draw()*3 : 1.35+draw()*1.25;
    obj.scale.set(h*(1.1+draw()*.65),h,1);
    obj.rotation.y=0;
    obj.updateMatrix();
    hedge.setMatrixAt(i,obj.matrix);
    hedge.setColorAt(i,objColor.setScalar(.36+.44*draw()));
  }
  scene.add(hedge);
  return hedge;
}

function addFlowers(scene, maps, obj, draw, upright) {
  const objColor=new T.Color();
  // Keep the bench and the beginning of the path clear.
  for(const [k,shift] of [['marigold',0],['dahlia',1],['lavender',2]]){
    const flowers=new T.InstancedMesh(upright,
      new T.MeshBasicMaterial({map:maps[k],alphaTest:.37,side:T.DoubleSide}),66);
    for(let i=0;i<flowers.count;i++){
      const cluster=Math.floor(i/3),front=cluster>=14;
      const left=cluster%2===0;
      const x=front?[-14,-11,-6,-2.8,.6,4.3,8.4,12.7][cluster-14]:
        cluster<6 ? [-13,-8,-4,0,3,12][cluster] : (left?-14.2:14.2);
      const z=front?10.5:cluster<6 ? -9.7 : -6+(cluster-6)*1.85;
      const h=.57+draw()*.64;
      obj.position.set(x+(draw()-.5)*2.7,.015,z+(draw()-.5)*1.35);
      obj.scale.set(h,h,1);
      obj.rotation.y=(front||cluster<6?0:(left ? .92 : -.92))+.25*(shift-1);
      obj.updateMatrix();
      flowers.setMatrixAt(i,obj.matrix);
      flowers.setColorAt(i,objColor.setScalar(.62+draw()*.34));
    }
    scene.add(flowers);
  }
}
