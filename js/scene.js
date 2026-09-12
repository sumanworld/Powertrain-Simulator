// WebGL assembly renderer. Engineering geometry is illustrative, not OEM CAD.
const canvas=$('scene'),overlay=$('labels-layer'),ctx=overlay.getContext('2d');
const T=THREE,world=new T.Scene(),glCamera=new T.PerspectiveCamera(36,1,.05,120),raycaster=new T.Raycaster();
let W=800,H=460,renderer=null,renderFailure=false;
try{
 renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75));renderer.setClearColor(0x101a26,0);
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const studio=new T.Scene();studio.background=new T.Color('#7e8c9a');
 for(const [p,s,c] of [[[-3,5,3],[7,.1,4],'#ffffff'],[[6,1,0],[.1,5,6],'#9bbdde'],[[0,2,-5],[8,3,.1],'#ffffff']]){const lightPanel=new T.Mesh(new T.BoxGeometry(...s),new T.MeshBasicMaterial({color:c}));lightPanel.position.set(...p);studio.add(lightPanel)}
 const pmrem=new T.PMREMGenerator(renderer);world.environment=pmrem.fromScene(studio,.08).texture;pmrem.dispose();studio.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
}catch(e){renderFailure=true;const message=document.createElement('p');message.className='render-error';message.textContent='3D rendering needs WebGL. Enable browser hardware acceleration or open this HTML in a recent Chrome, Edge, Firefox or Safari browser. The controls and calculations remain available.';canvas.parentElement.append(message)}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();renderFailure=true;$('flow-status').textContent='3D display interrupted. Reload the page to restore the graphics context.'});
world.add(new T.HemisphereLight(0xcfe7ff,0x293440,2.0));
const key=new T.DirectionalLight(0xfff0db,3.5);key.position.set(-3,8,5);key.castShadow=true;key.shadow.mapSize.set(1024,1024);Object.assign(key.shadow.camera,{left:-9,right:9,top:8,bottom:-8,near:.5,far:25});key.shadow.normalBias=.025;key.shadow.bias=-.0002;world.add(key);
const fill=new T.DirectionalLight(0x9dc9ff,2);fill.position.set(3,2,-5);world.add(fill);
const rim=new T.DirectionalLight(0xffffff,1.6);rim.position.set(5,5,1);world.add(rim);
const V=(a)=>new T.Vector3(...a),Y=new T.Vector3(0,1,0),Z=new T.Vector3(0,0,1);
const mat=(color,metalness=.65,roughness=.33,extra={})=>new T.MeshStandardMaterial({color,metalness,roughness,...extra});
const M={cast:mat('#5c727c',.6,.48),steel:mat('#b4c1c7',.92,.24),alloy:mat('#d0d5d7',.8,.31),dark:mat('#283943',.65,.43),rubber:mat('#151b20',.03,.85),tread:mat('#252c30',.02,.88),blue:mat('#489db7',.5,.30),copper:mat('#99705b',.78,.36),gold:mat('#cbae71',.82,.28),pipe:mat('#aab4b8',.9,.24),ceramic:mat('#aa9e8d',.04,.79),purple:mat('#8d7caa',.24,.53),green:mat('#629c88',.7,.35),black:mat('#0c1921',.10,.6)};
const assembly={},solidOnly=[],cutOnly=[],headParts=[],pistons=[],rods=[],cranks=[],valves=[],cams=[],wheels=[],spinners=[],labels3=[],exhaustMarkers=[],powerMarkers=[];
for(const name of ['overview','engine','clutch','transmission','drivetrain','exhaust','converter']){const g=new T.Group();g.userData.subsystem=name;assembly[name]=g;world.add(g)}
const unitBox=new T.BoxGeometry(1,1,1),unitSphere=new T.SphereGeometry(1,24,16),geomCache=new Map();
function mesh(parent,geometry,material,p=[0,0,0]){const o=new T.Mesh(geometry,material);o.position.set(...p);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o}
function box3(parent,p,size,material){const o=mesh(parent,unitBox,material,p);o.scale.set(...size);return o}
function roundBox(parent,p,size,material,r=.06){r=Math.min(r,...size.map(x=>x*.35));const [w,h,d]=size;const shape=new T.Shape();const x=-w/2,y=-h/2;shape.moveTo(x+r,y);shape.lineTo(x+w-r,y);shape.quadraticCurveTo(x+w,y,x+w,y+r);shape.lineTo(x+w,y+h-r);shape.quadraticCurveTo(x+w,y+h,x+w-r,y+h);shape.lineTo(x+r,y+h);shape.quadraticCurveTo(x,y+h,x,y+h-r);shape.lineTo(x,y+r);shape.quadraticCurveTo(x,y,x+r,y);const geo=new T.ExtrudeGeometry(shape,{depth:d-2*r,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:r*.45,bevelThickness:r,curveSegments:6});geo.translate(0,0,-d/2+r);return mesh(parent,geo,material,p)}
function cyl(parent,a,b,r,material,n=24,r2=r){const len=V(b).distanceTo(V(a)),key=[r,r2,len.toFixed(5),n].join(',');let geo=geomCache.get(key);if(!geo){geo=new T.CylinderGeometry(r2,r,len,n,1);geomCache.set(key,geo)}const o=mesh(parent,geo,material,V(a).add(V(b)).multiplyScalar(.5).toArray());o.quaternion.setFromUnitVectors(Y,V(b).sub(V(a)).normalize());return o}
function rodMesh(parent,r,material){const o=mesh(parent,new T.CylinderGeometry(r,r,1,12),material);return o}
function connect(o,a,b){const av=V(a),bv=V(b);o.position.copy(av.clone().add(bv).multiplyScalar(.5));o.scale.y=av.distanceTo(bv);o.quaternion.setFromUnitVectors(Y,bv.sub(av).normalize())}
function ring(parent,p,r,t,material,axis='y',arc=TAU){const o=mesh(parent,new T.TorusGeometry(r,t,8,48,arc),material,p);if(axis==='x')o.rotation.y=Math.PI/2;if(axis==='y')o.rotation.x=Math.PI/2;return o}
function pipe(parent,points,r,material){const curve=new T.CatmullRomCurve3(points.map(V),false,'centripetal');return mesh(parent,new T.TubeGeometry(curve,Math.max(16,points.length*9),r,10,false),material)}
function fasteners(parent,positions,axis='y'){const inst=new T.InstancedMesh(new T.CylinderGeometry(.026,.026,.035,6),M.steel,positions.length);const q=new T.Quaternion().setFromUnitVectors(Y,axis==='x'?new T.Vector3(1,0,0):axis==='z'?Z:Y),dummy=new T.Object3D();positions.forEach((p,i)=>{dummy.position.set(...p);dummy.quaternion.copy(q);dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix)});inst.castShadow=true;parent.add(inst);return inst}
function helixGear(parent,p,r,w,teeth,material,axis='x',twist=.14,taper=1){const verts=[],indices=[],N=teeth*4,layers=5;for(let j=0;j<=layers;j++){let z=-w/2+w*j/layers,k=1+(taper-1)*j/layers;for(let i=0;i<N;i++){let rad=r*(i%4===1||i%4===2?1:.86)*k,t=i*TAU/N+twist*j/layers;verts.push(Math.cos(t)*rad,Math.sin(t)*rad,z)}}for(let j=0;j<layers;j++)for(let i=0;i<N;i++){let a=j*N+i,b=j*N+(i+1)%N,c=b+N,d=a+N;indices.push(a,b,d,b,c,d)}let c0=verts.length/3;verts.push(0,0,-w/2);let c1=verts.length/3;verts.push(0,0,w/2);for(let i=0;i<N;i++){indices.push(c0,(i+1)%N,i,c1,layers*N+i,layers*N+(i+1)%N)}const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setIndex(indices);geo.computeVertexNormals();const g=new T.Group();g.position.set(...p);if(axis==='x')g.rotation.y=Math.PI/2;else if(axis==='y')g.rotation.x=Math.PI/2;parent.add(g);mesh(g,geo,material);cyl(g,[0,0,-w*.7],[0,0,w*.7],r*.23,M.steel,24);return g}
function tag(group,p,text,color='#c7d8e4',dy=-25,detail=false){labels3.push({group,p:V(p),text,color,dy,detail})}
function showSolid(o){solidOnly.push(o);return o}function showCut(o){cutOnly.push(o);return o}
const phases=[0,TAU*2/3,TAU*4/3,TAU*4/3+TAU,TAU*2/3+TAU,TAU];
function cycle(i){return ((angle+phases[i])%(TAU*2)+TAU*2)%(TAU*2)}
// Engine: cast bedplate, oil sump, six piston/rod/crank assemblies, 24 valves and twin cams.
{
 const g=assembly.engine;
 roundBox(g,[-2.25,-.25,0],[2.66,.43,.90],M.cast,.1);roundBox(g,[-2.25,-.48,0],[2.36,.22,.73],M.dark,.1);
 for(let x=-3.45;x<-.95;x+=.23){box3(g,[x,-.30,.448],[.038,.28,.025],M.cast);box3(g,[x,-.30,-.448],[.038,.28,.025],M.cast)}
 fasteners(g,Array.from({length:12},(_,i)=>[-3.48+i*.22,-.07,.40]));
 // Keep the far half of the block; the near side is removed in cutaway mode.
 roundBox(g,[-2.25,.48,-.32],[2.7,1.02,.18],M.cast);
 showSolid(roundBox(g,[-2.25,.48,.32],[2.7,1.02,.19],M.cast));
 for(const x of [-3.63,-.87])roundBox(g,[x,.44,0],[.14,.92,.73],M.cast,.04);
 cyl(g,[-3.72,.18,0],[-.71,.18,0],.09,M.steel);
 for(let i=0;i<6;i++){
  const x=-3.36+i*.435;
  const sleeve=new T.Mesh(new T.CylinderGeometry(.207,.207,.76,32,1,true,Math.PI/2,Math.PI),M.steel);sleeve.position.set(x,.69,0);g.add(sleeve);
  const piston=new T.Group();piston.position.x=x;g.add(piston);cyl(piston,[0,-.13,0],[0,.09,0],.178,M.alloy,32);cyl(piston,[0,.09,0],[0,.112,0],.177,M.steel,32);
  for(let j=0;j<3;j++)ring(piston,[0,.053-j*.036,0],.179,.009,M.dark);
  // Dark combustion bowl inset into crown.
  cyl(piston,[0,.112,0],[0,.115,0],.079,M.dark,24);ring(piston,[0,.114,0],.088,.009,M.alloy);
  cyl(piston,[-.21,-.05,0],[.21,-.05,0],.044,M.steel,16);
  pistons.push(piston);const rod=rodMesh(g,.045,M.alloy);rods.push(rod);
  const crank=new T.Group();crank.position.set(x,.18,0);g.add(crank);
  for(let side of [-.08,.08]){const counter=helixGear(crank,[side,0,0],.23,.052,12,M.cast,'x',0);counter.children[0].scale.set(1,.82,1);cyl(crank,[side-.025,.18,0],[side+.025,.18,0],.105,M.steel,16)}
  cyl(crank,[-.09,.18,0],[.09,.18,0],.068,M.steel);cranks.push(crank);
  const gas=mesh(g,new T.CylinderGeometry(.166,.166,1,24),new T.MeshStandardMaterial({color:'#7fbdd5',emissive:'#517fa0',emissiveIntensity:.3,transparent:true,opacity:.20,depthWrite:false,metalness:0,roughness:1}));gas.position.x=x;gas.userData.cylinder=i;showCut(gas);piston.userData.gas=gas;
 }
 const head=new T.Group();g.add(head);headParts.push(head);
 roundBox(head,[-2.25,1.24,-.23],[2.77,.19,.23],M.alloy,.03);
 const top=roundBox(head,[-2.25,1.51,0],[2.81,.27,.80],M.dark,.08);showSolid(top);
 for(let i=0;i<6;i++){
  const x=-3.36+i*.435;
  for(const z of [-.12,.12])for(const dx of [-.085,.085]){
   const valve=new T.Group();valve.position.set(x+dx,1.21,z);head.add(valve);cyl(valve,[0,-.06,0],[0,.26,0],.016,M.steel,12);cyl(valve,[0,-.08,0],[0,-.062,0],.052,M.alloy,16);
   for(let k=0;k<5;k++)ring(valve,[0,.13+k*.021,0],.029,.006,M.steel);
   valves.push({o:valve,cylinder:i,intake:z<0,y:1.21});
  }
  cyl(head,[x,1.15,0],[x,1.60,0],.027,M.gold,12);cyl(head,[x,1.57,0],[x,1.68,0],.038,M.dark,12);
  pipe(head,[[x,1.65,0],[x+.045,1.76,.10],[x+.045,1.75,.40]],.011,M.steel);
 }
 cyl(head,[-3.54,1.75,.40],[-1.00,1.75,.40],.046,M.steel,20);
 for(let z of [-.19,.19]){cyl(head,[-3.54,1.55,z],[-1,1.55,z],.037,M.steel,16);for(let i=0;i<6;i++){let cam=new T.Group();cam.position.set(-3.36+i*.435,1.55,z);head.add(cam);const lobe=cyl(cam,[-.034,0,0],[.034,0,0],.074,M.gold,20);lobe.scale.z=.78;cams.push({o:cam,i})}}
 fasteners(head,Array.from({length:12},(_,i)=>[-3.51+i*.22,1.37,-.34]));

 const pulley=helixGear(g,[-3.76,.18,0],.31,.10,40,M.dark,'x',0);spinners.push({o:pulley,kind:'engine'});
 for(let z of [-.22,.22])ring(g,[-3.82,.18,z*.1],.26,.018,M.rubber,'x');
 // Oil and fuel filter bowls.
 for(let x of [-3.05,-2.63]){cyl(g,[x,.08,.56],[x,.51,.56],.105,M.alloy,24);cyl(g,[x,.51,.56],[x,.56,.56],.12,M.dark,24)}
 // Manifold runner per cylinder, turbo volute and intake plumbing.
 for(let i=0;i<6;i++)pipe(g,[[-3.36+i*.435,1.15,.25],[-3.36+i*.435,.98,.58],[-3.26+i*.435,.93,.76]],.053,M.copper);
 pipe(g,[[-3.38,.93,.76],[-2.5,.93,.76],[-1.55,.93,.76],[-1.10,.81,.92]],.105,M.copper);
 const turbo=new T.Group();turbo.position.set(-1.05,.75,1.02);g.add(turbo);
 ring(turbo,[0,0,0],.235,.085,M.copper,'z',TAU*.91);ring(turbo,[0,0,.34],.218,.093,M.alloy,'z',TAU*.94);
 cyl(turbo,[0,0,.01],[0,0,.36],.13,M.steel);cyl(turbo,[0,0,.30],[0,0,.49],.155,M.dark);
 const impeller=helixGear(turbo,[0,0,.47],.145,.04,14,M.alloy,'z',.45,.55);spinners.push({o:impeller,kind:'turbo'});
 pipe(g,[[-1.05,.96,1.34],[-1.45,1.15,1.26],[-3.87,1.13,1.06],[-4.10,.90,.62]],.09,M.blue);
 roundBox(g,[-4.04,.61,0],[.19,1.24,1.20],M.dark,.04);for(let i=0;i<18;i++)box3(g,[-4.15,.06+i*.061,0],[.028,.018,1.08],M.alloy);
 for(let z of [-.56,.56])roundBox(g,[-4.05,.60,z],[.29,1.24,.10],M.alloy,.04);
 pipe(g,[[-4.05,1.15,-.6],[-3.65,1.25,-.67],[-1.35,1.25,-.67]],.082,M.blue);
 for(let i=0;i<6;i++)pipe(g,[[-3.36+i*.435,1.25,-.67],[-3.36+i*.435,1.22,-.43],[-3.36+i*.435,1.16,-.20]],.045,M.blue);
 pipe(g,[[-2.55,.94,.75],[-2.65,1.80,.74],[-2.65,1.86,-.72],[-2.65,1.26,-.70]],.038,M.pipe);
 roundBox(g,[-2.65,1.86,0],[.37,.19,.90],M.alloy,.03);for(let i=0;i<8;i++)box3(g,[-2.80+i*.043,1.97,0],[.014,.02,.76],M.dark);
 tag('engine',[-2.1,1.85,0],'OM 471 · inline-six','#85d9ef',-45);
 tag('engine',[-2.65,2.0,-.4],'Cooled EGR','#bbc3ed',-40,true);tag('engine',[-1.05,1.12,1.3],'Turbocharger','#ecc9a2',-30,true);tag('engine',[-4.1,1.18,0],'Charge-air cooler','#bceaf4',-25,true);tag('engine',[-2.2,.08,.15],'Crankshaft + rods','#cad6df',55,true);
}
// Generic single-disc diaphragm clutch. Release travel and gaps are exaggerated.
const clutchParts={fingers:[]};M.friction=mat('#755243',.08,.83,{emissive:'#cc3311',emissiveIntensity:0});
function annulus(parent,x,inner,outer,thickness,material){const s=new T.Shape();s.absarc(0,0,outer,0,TAU,false);const hole=new T.Path();hole.absarc(0,0,inner,0,TAU,true);s.holes.push(hole);const geo=new T.ExtrudeGeometry(s,{depth:thickness,bevelEnabled:false,steps:1,curveSegments:48});geo.translate(0,0,-thickness/2);const o=mesh(parent,geo,material,[x,0,0]);o.rotation.y=Math.PI/2;return o}
{
 const g=assembly.clutch;g.position.y=0;
 const fly=new T.Group();fly.position.set(-.85,.18,0);g.add(fly);clutchParts.fly=fly;
 cyl(fly,[-.08,0,0],[.08,0,0],.445,M.steel,48);helixGear(fly,[0,0,0],.465,.10,48,M.steel,'x',0);annulus(fly,.085,.17,.417,.012,M.alloy);box3(fly,[.10,.31,0],[.013,.16,.018],M.blue);
 fasteners(fly,Array.from({length:8},(_,i)=>[.10,.13*Math.cos(i*TAU/8),.13*Math.sin(i*TAU/8)]),'x');
 const disc=new T.Group();disc.position.set(-.67,.18,0);g.add(disc);clutchParts.disc=disc;
 annulus(disc,0,.12,.402,.027,M.dark);for(const x of [-.022,.022]){annulus(disc,x,.245,.408,.012,M.friction);for(const r of [.28,.34,.392])ring(disc,[x+Math.sign(x)*.009,0,0],r,.0025,M.dark,'x')}
 const hub=helixGear(disc,[0,0,0],.092,.16,18,M.steel,'x',0);annulus(disc,0,.09,.218,.065,M.alloy);
 for(let i=0;i<6;i++){const th=i*TAU/6,spring=new T.Group();spring.position.set(0,.175*Math.cos(th),.175*Math.sin(th));spring.rotation.x=th;disc.add(spring);for(let k=0;k<8;k++)ring(spring,[0,.008,k*.011-.038],.026,.006,M.gold,'z');}
 box3(disc,[.047,.32,0],[.014,.16,.022],M.gold);
 const plate=new T.Group();plate.position.set(-.54,.18,0);g.add(plate);clutchParts.plate=plate;annulus(plate,0,.20,.42,.07,M.alloy);annulus(plate,.042,.25,.405,.016,M.steel);
 const cover=new T.Group();cover.position.set(-.34,.18,0);g.add(cover);clutchParts.cover=cover;annulus(cover,0,.29,.445,.06,M.cast);
 for(let i=0;i<9;i++){let a=i*TAU/9;box3(cover,[-.15,.424*Math.cos(a),.424*Math.sin(a)],[.30,.033,.033],M.cast)}
 fasteners(cover,Array.from({length:12},(_,i)=>[.043,.41*Math.cos(i*TAU/12),.41*Math.sin(i*TAU/12)]),'x');
 for(let i=0;i<18;i++){let th=i*TAU/18;const finger=rodMesh(cover,.011,M.steel);clutchParts.fingers.push({o:finger,th});}
 const bearing=new T.Group();bearing.position.set(-.095,.18,0);g.add(bearing);clutchParts.bearing=bearing;annulus(bearing,0,.077,.135,.075,M.cast);ring(bearing,[-.045,0,0],.115,.014,M.steel,'x');
 cyl(g,[-.72,.18,0],[.16,.18,0],.060,M.steel,24);
 // Actuator and fork are housing-fixed, not rotating with the pressure plate.
 roundBox(g,[.015,-.27,.48],[.28,.25,.25],M.dark,.04);cyl(g,[.015,-.15,.48],[.015,.13,.48],.032,M.steel,12);
 const fork=rodMesh(g,.025,M.blue);clutchParts.fork=fork;
 const bell=showSolid(cyl(g,[-1,.18,0],[.09,.18,0],.52,M.cast,40,.39));
 const half=mesh(g,new T.CylinderGeometry(.39,.52,1.09,36,1,true,Math.PI,Math.PI),M.cast,[-.455,.18,0]);half.rotation.z=Math.PI/2;showCut(half);
 tag('clutch',[-.75,.77,0],'Dry clutch · engine ↔ gearbox','#f5c995',-32);
 tag('clutch',[-.85,.57,-.2],'Flywheel · engine speed','#80e0f3',-50,true);
 tag('clutch',[-.67,.18,.42],'Friction disc · input speed','#ffd094',55,true);
 tag('clutch',[-.48,.58,.2],'Pressure plate','#d9e3e8',-25,true);
 tag('clutch',[-.24,.42,-.15],'Diaphragm spring','#dbe3e8',-45,true);
 tag('clutch',[-.095,.18,.15],'Release bearing + actuator','#90d6eb',78,true);
}
function animateClutch(c,e){const spread=state.view==='clutch'?e:0,release=1-c.clamp/100;
 clutchParts.fly.position.x=-.85-spread*.65;clutchParts.fly.rotation.x=angle;
 clutchParts.disc.position.x=-.67-spread*.18;clutchParts.disc.rotation.x=inputAngle;
 clutchParts.plate.position.x=-.54+release*.08+spread*.34;clutchParts.plate.rotation.x=angle;
 clutchParts.cover.position.x=-.34+spread*.68;clutchParts.cover.rotation.x=angle;
 clutchParts.bearing.position.x=-.095-release*.07+spread*1.02;
 for(const f of clutchParts.fingers){const a=f.th;connect(f.o,[0,.29*Math.cos(a),.29*Math.sin(a)],[.14-release*.09,.098*Math.cos(a),.098*Math.sin(a)])}
 connect(clutchParts.fork,[.015,.13,.48],[clutchParts.bearing.position.x,.18,.13]);
 M.friction.emissiveIntensity=Math.min(.95,c.heat/100);clutchParts.disc.userData.slipRPM=c.delta;
}

// Automated manual gearbox: ribbed alloy housing, clutch pack, helical pairs and selectors.
let inputShaft,outputShaft,gearsets=[],selectors=[];
{
 const g=assembly.transmission;

 roundBox(g,[.65,-.35,0],[1.83,.19,1.02],M.cast,.045);roundBox(g,[.65,.07,-.42],[1.85,.88,.16],M.alloy,.045);
 showSolid(roundBox(g,[.65,.09,.43],[1.85,.92,.16],M.alloy,.045));showSolid(roundBox(g,[.65,.55,0],[1.84,.15,.90],M.alloy,.04));
 for(let i=0;i<12;i++){const x=-.20+i*.158;box3(g,[x,-.37,.49],[.032,.20,.032],M.alloy);box3(g,[x,.09,-.52],[.033,.76,.033],M.alloy)}
 inputShaft=new T.Group();inputShaft.position.set(-.17,.18,0);g.add(inputShaft);cyl(inputShaft,[0,0,0],[1.75,0,0],.065,M.steel);spinners.push({o:inputShaft,kind:'input',axis:'x'});
 cyl(g,[-.12,-.19,.24],[1.47,-.19,.24],.065,M.steel);
 for(let i=0;i<3;i++){
  const x=.03+i*.51,r=.185+i*.025,R=.29-i*.025;
  const upper=helixGear(g,[x,.18,0],r,.15,18+i*2,M.steel,'x',.20),lower=helixGear(g,[x,-.19,.24],R,.15,28-i*2,M.gold,'x',-.20);
  gearsets.push({upper,lower,ratio:r/R});
  const sel=ring(g,[x+.18,.18,0],.22,.023,M.blue,'x');selectors.push(sel);pipe(g,[[x+.18,.18,.22],[x+.18,.48,.22],[x+.18,.56,-.21]],.023,M.blue);
 }
 cyl(g,[-.10,.56,-.21],[1.55,.56,-.21],.027,M.steel);
 roundBox(g,[1.14,.65,-.14],[.48,.23,.43],M.dark,.04);for(let i=0;i<3;i++)cyl(g,[.97+i*.14,.63,-.37],[.97+i*.14,.69,-.37],.04,M.black);
 cyl(g,[1.48,.18,0],[1.70,.18,0],.18,M.cast,32);
 outputShaft=helixGear(g,[1.62,.18,0],.19,.095,20,M.steel,'x',0);spinners.push({o:outputShaft,kind:'output'});
 fasteners(g,Array.from({length:10},(_,i)=>[-.08+i*.17,-.24,.52]),'z');
 tag('transmission',[.55,.81,0],'G 211-12 · PowerShift 3','#ffd1a0',-40);
 tag('transmission',[-.44,.53,.1],'Automated dry clutch','#ead6bb',-50,true);
 tag('transmission',[.05,-.12,.45],'Splitter','#ffd2a1',55,true);tag('transmission',[.56,-.12,.45],'Main section','#ffd2a1',55,true);tag('transmission',[1.1,-.12,.45],'Range section','#ffd2a1',55,true);
}
// Drivetrain: universal joints, hollow propeller shaft, axle case, differential, hubs and dual tyres.
let propshaft,diffCarrier,leftSide,rightSide,spider;
function makeWheel(parent,x,z,side,front=false){const g=new T.Group();g.position.set(x,-.65,z);parent.add(g);const tyre=mesh(g,new T.TorusGeometry(.431,.128,12,56),M.rubber);tyre.scale.z=1.35;
 for(let dz of [-.12,.12]){ring(g,[0,0,dz],.416,.009,M.tread,'z');ring(g,[0,0,dz],.484,.007,M.tread,'z')}
 cyl(g,[0,0,-.133],[0,0,.133],.315,M.alloy,40);cyl(g,[0,0,-.145],[0,0,.145],.223,M.steel,40);cyl(g,[0,0,-.175],[0,0,.175],.11,M.cast,28);
 const holes=[];for(let i=0;i<10;i++){let t=i*TAU/10;for(let d of [-.136,.136]){cyl(g,[.26*Math.cos(t),.26*Math.sin(t),d],[.26*Math.cos(t),.26*Math.sin(t),d+Math.sign(d)*.008],.032,M.dark,12)}holes.push([.158*Math.cos(t),.158*Math.sin(t),side*.152])}fasteners(g,holes,'z');
 const count=40*4,inst=new T.InstancedMesh(new T.BoxGeometry(.064,.020,.064),M.tread,count),dummy=new T.Object3D();let j=0;for(let i=0;i<40;i++)for(let k=0;k<4;k++){let t=i*TAU/40+(k%2)*.045;dummy.position.set(.553*Math.sin(t),.553*Math.cos(t),-.106+k*.071);dummy.rotation.set(0,0,-t);dummy.updateMatrix();inst.setMatrixAt(j++,dummy.matrix)}inst.castShadow=true;g.add(inst);wheels.push({o:g,side,front});return g}
{
 const g=assembly.drivetrain;
 propshaft=new T.Group();propshaft.position.set(1.67,.18,0);propshaft.quaternion.setFromUnitVectors(Y,V([3.83,-.47,0]).sub(V([1.67,.18,0])).normalize());g.add(propshaft);const length=V([3.83,-.47,0]).distanceTo(V([1.67,.18,0]));cyl(propshaft,[0,0,0],[0,length,0],.079,M.steel);for(let y of [.1,length-.1]){cyl(propshaft,[0,y-.05,0],[0,y+.05,0],.10,M.cast);cyl(propshaft,[-.135,y,0],[.135,y,0],.033,M.alloy);cyl(propshaft,[0,y,-.135],[0,y,.135],.033,M.alloy)}
 for(let i=0;i<8;i++)box3(propshaft,[.075*Math.cos(i*TAU/8),.23,.075*Math.sin(i*TAU/8)],[.011,.24,.011],M.alloy);
 // Solid axle tubes stay in cutaway; exposed half shafts run through the center.
 for(const side of [-1,1]){cyl(g,[4.15,-.53,side*.38],[4.15,-.53,side*1.00],.13,M.cast,32,.16);cyl(g,[4.15,-.53,side*.96],[4.15,-.53,side*1.15],.25,M.dark,32);for(let dz of [.98,1.04])ring(g,[4.15,-.53,side*dz],.25,.013,M.steel,'z')}
 const pumpkin=mesh(g,unitSphere,M.cast,[4.15,-.53,0]);pumpkin.scale.set(.49,.43,.44);showSolid(pumpkin);
 const backCase=mesh(g,new T.SphereGeometry(.45,28,18,Math.PI,Math.PI),M.cast,[4.15,-.53,0]);showCut(backCase);
 diffCarrier=new T.Group();diffCarrier.position.set(4.15,-.53,0);g.add(diffCarrier);
 const crown=helixGear(diffCarrier,[0,0,-.19],.355,.105,36,M.gold,'z',.19,.94);
 for(let d of [-.20,.20])ring(diffCarrier,[0,0,d],.263,.025,M.steel,'z');
 for(let t of [0,Math.PI])cyl(diffCarrier,[.22*Math.cos(t),.22*Math.sin(t),-.19],[.22*Math.cos(t),.22*Math.sin(t),.19],.029,M.steel);
 leftSide=helixGear(g,[4.15,-.53,-.12],.148,.11,16,M.steel,'z',0,.68);rightSide=helixGear(g,[4.15,-.53,.12],.148,.11,16,M.steel,'z',0,1.45);
 spider=helixGear(diffCarrier,[0,.125,0],.12,.085,12,M.gold,'y',0,.65);
 const pinion=helixGear(g,[3.85,-.53,-.15],.151,.14,14,M.steel,'x',.18,.66);spinners.push({o:pinion,kind:'output'});
 makeWheel(g,4.15,-1.10,-1);makeWheel(g,4.15,-1.45,-1);makeWheel(g,4.15,1.10,1);makeWheel(g,4.15,1.45,1);
 for(let z of [-.67,.67]){roundBox(g,[4.15,-.30,z],[.53,.08,.28],M.cast,.025);cyl(g,[4.15,-.29,z],[4.15,.13,z],.165,M.rubber);for(let yy of [-.2,-.1,0])ring(g,[4.15,yy,z],.166,.011,M.tread)}
 tag('drivetrain',[4.14,.17,0],'Rear axle · final drive','#a2e2c7',-40);tag('drivetrain',[2.35,.30,0],'Propeller shaft + U-joints','#bbe3d7',-35,true);tag('drivetrain',[4.16,-.5,0],'Differential gears','#d7e8dc',70,true);
 tag('drivetrain',[4.15,-.16,-1.5],'Left rear','#bcded0',-30,true);tag('drivetrain',[4.15,-.16,1.5],'Right rear','#bcded0',-30,true);
}
// Frame and non-driven front axle give context without hiding the powertrain.
{
 const g=assembly.overview;for(let z of [-.73,.73]){box3(g,[.20,-.45,z],[8.90,.23,.05],M.dark);box3(g,[.20,-.56,z],[8.90,.035,.17],M.dark);box3(g,[.20,-.34,z],[8.90,.035,.17],M.dark);fasteners(g,Array.from({length:20},(_,i)=>[-3.9+i*.42,-.43,z+Math.sign(z)*.03]),'z')}
 for(let x of [-3.8,-.6,1.8,3.9])box3(g,[x,-.44,0],[.12,.14,1.50],M.dark);
 cyl(g,[-3.10,-.65,-1.12],[-3.10,-.65,1.12],.082,M.cast);
 makeWheel(g,-3.10,-1.29,-1,true);makeWheel(g,-3.10,1.29,1,true);
 for(let z of [-.66,.66])for(let i=0;i<3;i++)box3(g,[-3.1,-.50-i*.029,z],[1.06-i*.14,.026,.11],M.cast);
}
// One-box educational aftertreatment section: canister walls, porous substrates, dosing and sensors.
const filterBodies=[];let adblueSpray;
{
 const g=assembly.exhaust,z=2.08;
 pipe(g,[[-1.05,.75,1.04],[-.91,.35,1.16],[-.95,-.05,1.95],[-.59,-.05,z]],.084,M.copper);
 for(let i=0;i<9;i++)ring(g,[-.90,.33-i*.023,1.28+i*.025],.088,.014,M.pipe,'y');
 roundBox(g,[.74,-.48,z],[2.83,.10,.86],M.dark,.025);
 const shell=roundBox(g,[.75,-.05,z],[2.88,.78,.88],M.pipe,.11);showSolid(shell);
 // The lower/back wall and mounting straps remain in section view.
 roundBox(g,[.75,-.12,z-.37],[2.88,.64,.07],M.pipe,.04);
 const xs=[-.28,.34,1.34,1.96],names=['DOC','DPF','SCR','ASC'];
 xs.forEach((x,i)=>{
  const material=[M.ceramic,M.ceramic,M.purple,M.green][i];
  const substrate=cyl(g,[x-.23,-.05,z],[x+.23,-.05,z],.298,material,40);showCut(substrate);filterBodies.push(substrate);
  for(let dx of [-.25,.25]){ring(g,[x+dx,-.05,z],.323,.019,M.steel,'x');fasteners(g,Array.from({length:8},(_,j)=>[x+dx,-.05+.354*Math.cos(j*TAU/8),z+.354*Math.sin(j*TAU/8)]),'x')}
  // Open parallel channels at the cut face. Alternating DPF plugs distinguish wall-flow filtering.
  const positions=[];for(let j=-6;j<=6;j++)for(let k=-6;k<=6;k++)if(j*j+k*k<39&&(i!==1||(j+k)%2===0))positions.push([x+.232,-.05+j*.043,z+k*.043]);
  const holes=new T.InstancedMesh(new T.BoxGeometry(.009,.027,.027),M.black,positions.length),dummy=new T.Object3D();positions.forEach((p,j)=>{dummy.position.set(...p);dummy.updateMatrix();holes.setMatrixAt(j,dummy.matrix)});g.add(holes);showCut(holes);
  if(i<3)cyl(g,[x+.25,-.05,z],[xs[i+1]-.25,-.05,z],.12,M.pipe);
  tag('exhaust',[x,.46,z],names[i],['#edcaa4','#e3d3b9','#d7c6ff','#bdebd7'][i],-28,true);
 });
 for(let x of [-.45,2.15]){roundBox(g,[x,-.02,z+.44],[.075,.69,.035],M.dark,.01);roundBox(g,[x,-.02,z-.44],[.075,.69,.035],M.dark,.01)}
 // Temperature and NOx probes, plus a differential-pressure pair across DPF.
 for(let x of [-.48,.75,2.28]){cyl(g,[x,.27,z],[x,.46,z],.022,M.steel,12);cyl(g,[x,.43,z],[x,.50,z],.039,M.dark,12);pipe(g,[[x,.50,z],[x+.10,.56,z-.16],[x+.10,.42,z-.48]],.010,M.black)}
 roundBox(g,[.3,.56,z-.54],[.30,.16,.20],M.dark,.02);for(let x of [.08,.60])pipe(g,[[x,.21,z],[x,.45,z-.20],[.3,.52,z-.54]],.012,M.pipe);
 // DEF reservoir, neck, supply line, metering module and nozzle.
 roundBox(g,[.72,.59,z-.89],[.51,.63,.47],M.dark,.06);cyl(g,[.72,.9,z-.89],[.72,.96,z-.89],.066,M.blue,20);
 for(let y of [.38,.75])box3(g,[.72,y,z-.645],[.49,.025,.016],M.steel);
 pipe(g,[[.72,.70,z-.65],[.95,.66,z-.53],[.95,.41,z],[.95,.09,z]],.017,M.blue);
 roundBox(g,[.95,.38,z],[.17,.18,.16],M.blue,.03);cyl(g,[.95,.31,z],[.95,.14,z],.026,M.steel,12);
 const mixer=helixGear(g,[.97,-.05,z],.20,.028,8,M.steel,'x',.45);showCut(mixer);
 pipe(g,[[2.23,-.05,z],[2.63,-.05,z],[2.85,-.23,z+.05]],.11,M.pipe);
 cyl(g,[2.85,-.23,z+.05],[2.94,-.27,z+.05],.096,M.black,24);
 tag('exhaust',[.85,.93,z],'Euro VI · one-box system','#cbb8ff',-34);tag('exhaust',[.72,1.05,z-.89],'AdBlue reservoir','#9cdbf0',-30,true);tag('exhaust',[.3,.70,z-.54],'Δp sensor · DPF','#d5dce5',-30,true);
 // A turbine silhouette in isolated aftertreatment view connects it to the engine.
 const turboRef=new T.Group();turboRef.position.set(-1.05,.75,1.04);g.add(turboRef);ring(turboRef,[0,0,0],.22,.075,M.copper,'z');turboRef.userData.onlyExhaust=true;
 for(let i=0;i<24;i++){const marker=mesh(g,new T.SphereGeometry(.027,8,6),new T.MeshBasicMaterial({color:'#f0b878'}));marker.castShadow=false;exhaustMarkers.push(marker)}
 adblueSpray=new T.Group();g.add(adblueSpray);for(let i=0;i<7;i++){const m=mesh(adblueSpray,new T.SphereGeometry(.016,6,4),new T.MeshBasicMaterial({color:'#68dcff'}));m.castShadow=false}
}
// Generic converter cutaway. Axial separation is exaggerated for inspection.
const converterParts={};let converterPumpAngle=0,converterTurbineAngle=0,converterFlowTime=0;
{
 const g=assembly.converter;
 for(const [name,x,col,reverse]of [['pump',-.30,M.blue,1],['turbine',.30,M.gold,-1],['stator',0,M.purple,1]]){
  const rotor=new T.Group();rotor.position.set(x,.12,0);g.add(rotor);converterParts[name]=rotor;
  const outer=name==='stator'?.42:.87,inner=name==='stator'?.15:.28;
  annulus(rotor,0,inner,outer,.045,col);cyl(rotor,[-.11,0,0],[.11,0,0],inner*.94,M.steel);
  const count=name==='stator'?15:28;
  for(let i=0;i<count;i++){
   const verts=[],ids=[];
   for(let j=0;j<=12;j++){const t=j/12,r=inner+(outer-inner)*t,a=i/count*TAU+reverse*.44*Math.sin(t*Math.PI/2),depth=(name==='stator'?.11:.23)*Math.sin(t*Math.PI);verts.push(-depth/2,r*Math.sin(a),r*Math.cos(a),depth/2,r*Math.sin(a+.07),r*Math.cos(a+.07));if(j<12){const k=j*2;ids.push(k,k+1,k+2,k+1,k+3,k+2)}}
   const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setIndex(ids);geo.computeVertexNormals();const material=col.clone();material.side=T.DoubleSide;mesh(rotor,geo,material);
  }
  ring(rotor,[0,0,0],outer,.022,M.steel,'x');
 }
 cyl(g,[-1.4,.12,0],[-.42,.12,0],.12,M.blue);cyl(g,[.42,.12,0],[1.4,.12,0],.10,M.gold);
 const lock=new T.Group();lock.position.set(-.62,.12,0);g.add(lock);converterParts.lock=lock;annulus(lock,0,.23,.77,.04,M.green);for(let i=0;i<12;i++){let a=i/12*TAU;box3(lock,[0,.62*Math.sin(a),.62*Math.cos(a)],[.08,.035,.04],M.steel)}
 const housing=ring(g,[0,.12,0],.98,.10,M.cast,'x',TAU*.70);showSolid(housing);
 ring(g,[0,.12,0],.98,.055,M.cast,'x',TAU*.48);
 converterParts.dots=[];for(let i=0;i<28;i++){const m=mesh(g,new T.SphereGeometry(.029,8,6),new T.MeshBasicMaterial({color:'#8ae7ff'}));m.castShadow=false;converterParts.dots.push(m)}
 tag('converter',[-.9,.12,0],'Engine → pump','#83dcf0',-65,true);tag('converter',[.9,.12,0],'Turbine → gearbox','#ffd08a',55,true);tag('converter',[0,.48,0],'Stator · one-way reaction','#c9a8ff',-70,true);tag('converter',[-.62,-.43,0],'Lock-up friction plate','#8dedb7',55,true);
}
function animateConverter(e){const c=converterResult(Number($('converter-pump').value)||1200,Number($('converter-ratio').value)/100,$('converter-lock').checked),spread=.12+e*.65;
 converterParts.pump.position.x=-.3-spread;converterParts.turbine.position.x=.3+spread;converterParts.lock.position.x=-.3-spread-(c.locked?.055:.20);converterParts.pump.rotation.x=converterPumpAngle;converterParts.turbine.rotation.x=converterTurbineAngle;converterParts.lock.rotation.x=converterPumpAngle;converterParts.stator.rotation.x=c.stator==='Holding reaction'?0:converterTurbineAngle;
 converterParts.dots.forEach((m,i)=>{const a=(converterFlowTime+i/28)*TAU,t=(i%4)/4*TAU+converterPumpAngle*.12,r=.55+.30*Math.cos(a);m.position.set((.33+spread)*Math.sin(a),.12+r*Math.sin(t),r*Math.cos(t));m.visible=state.flow&&!c.locked});
}

const floor=mesh(world,new T.PlaneGeometry(200,200),new T.ShadowMaterial({opacity:.28}),[0,-1.24,0]);floor.rotation.x=-Math.PI/2;floor.castShadow=false;
const grid=new T.GridHelper(28,56,0x496475,0x2a4050);grid.position.y=-1.245;grid.material.transparent=true;grid.material.opacity=.27;world.add(grid);
const flowGroup=new T.Group();world.add(flowGroup);for(let i=0;i<18;i++){const m=mesh(flowGroup,new T.SphereGeometry(.028,8,6),new T.MeshBasicMaterial({color:'#85e8ba',depthTest:false}));m.castShadow=false;m.renderOrder=10;powerMarkers.push(m)}
function samplePath(points,t){let lengths=[],total=0;for(let i=1;i<points.length;i++){const len=V(points[i]).distanceTo(V(points[i-1]));lengths.push(len);total+=len}let d=t*total;for(let i=0;i<lengths.length;i++){if(d<=lengths[i])return V(points[i]).lerp(V(points[i+1]),d/lengths[i]);d-=lengths[i]}return V(points.at(-1))}
function animateAssembly(){const c=calculate(),e=state.explode/100;
 for(const [name,g]of Object.entries(assembly)){g.visible=(state.view==='overview'&&name!=='converter')||state.view===name||(name==='clutch'&&state.view==='transmission');g.position.set(0,0,0)}
 assembly.engine.position.x=state.view==='overview'?-e*.45:0;assembly.drivetrain.position.x=state.view==='overview'?e*.65:0;assembly.exhaust.position.z=e*.9;
 for(const o of solidOnly)o.visible=!state.cutaway;for(const o of cutOnly)o.visible=state.cutaway;
 for(const head of headParts)head.position.y=state.cutaway?.22+e*.80:0;
 for(let i=0;i<6;i++){const a=angle+phases[i],p=pistons[i],x=p.position.x,py=.18+.18*Math.cos(a)+Math.sqrt(.6*.6-(.18*Math.sin(a))**2);p.position.y=py;const pin=[x,.18+.18*Math.cos(a),.18*Math.sin(a)];connect(rods[i],pin,[x,py-.05,0]);cranks[i].rotation.x=a;const gas=p.userData.gas,top=1.145,h=Math.max(.012,top-(py+.115));gas.position.y=top-h/2;gas.scale.y=h;let stroke=Math.floor(cycle(i)/Math.PI),col=['#76b6d7','#b3a3d2',state.brake||state.load===0?'#9da9b1':'#ff893e','#8d9daa'][stroke];gas.material.color.set(col);gas.material.emissive.set(col);gas.material.opacity=stroke===2&&!state.brake&&state.load>0?.28+.12*state.load/100:.15;gas.material.emissiveIntensity=stroke===2&&!state.brake?1.0:.25;}
 for(const v of valves){const th=cycle(v.cylinder),stroke=Math.floor(th/Math.PI),lift=(v.intake?stroke===0:stroke===3)?Math.sin(th%Math.PI)*.065:0;v.o.position.y=v.y-lift}
 for(const cam of cams)cam.o.rotation.x=(angle+phases[cam.i])/2;
 for(const {o,kind,axis}of spinners){const a=kind==='engine'?angle:kind==='input'?inputAngle:kind==='turbo'?angle*3:outputAngle;o.rotation[axis||'z']=a}
 animateClutch(c,e);animateConverter(e);
 gearsets.forEach((s,i)=>{const a=inputAngle/(1+i);s.upper.rotation.z=a;s.lower.rotation.z=-a*s.ratio;selectors[i].material=state.gear!==0?M.blue:M.cast;selectors[i].position.x=.03+i*.51+.16+(state.gear!==0&&Math.abs(state.gear)%2?.04:0)});
 if(!propshaft.userData.baseQuaternion)propshaft.userData.baseQuaternion=propshaft.quaternion.clone();propshaft.quaternion.copy(propshaft.userData.baseQuaternion).multiply(new T.Quaternion().setFromAxisAngle(Y,outputAngle));diffCarrier.rotation.z=(leftAngle+rightAngle)/2;leftSide.rotation.z=leftAngle;rightSide.rotation.z=rightAngle;spider.rotation.z=(leftAngle-rightAngle)/2;
 for(const w of wheels)w.o.rotation.z=(w.front?(leftAngle+rightAngle)/2:w.side<0?leftAngle:rightAngle);
 for(const o of assembly.exhaust.children)if(o.userData.onlyExhaust)o.visible=state.view==='exhaust';
 exhaustMarkers.forEach((m,i)=>{const t=(angle*.035+i/exhaustMarkers.length)%1;m.position.copy(samplePath([[-1.05,.75,1.04],[-.91,.35,1.16],[-.95,-.05,1.95],[-.59,-.05,2.08],[2.85,-.23,2.13]],t));m.position.y+=.03;m.material.color.set(m.position.x>1.5&&state.adblue&&state.temp>180?'#a0e6c3':'#f1b778');m.visible=state.flow});
 adblueSpray.visible=state.adblue&&state.temp>180&&state.flow;adblueSpray.children.forEach((m,i)=>{const t=(angle*.06+i/7)%1;m.position.set(.95+(i%3-1)*.02*t,.24-.27*t,2.08+(i%2?.03:-.03)*t)});
 flowGroup.visible=state.flow&&c.connected&&Math.abs(c.transmitted)>1&&(state.view==='overview'||state.view==='drivetrain');powerMarkers.forEach((m,i)=>{let t=((angle*.08*(c.transmitted<0?-1:1)+i/18)%1+1)%1;m.position.copy(samplePath([[-.72,.18,0],[1.65,.18,0],[3.85,-.5,0],[4.15,-.5,0]],t));m.material.color.set(c.transmitted<0?'#ffc076':'#80e5b8')});
}
function projectPoint(p){const v=p.clone().project(glCamera);return [W*(v.x+1)/2,H*(1-v.y)/2,v.z]}
function drawLabels(){ctx.clearRect(0,0,W,H);if(!state.labels)return;let used=[];for(const tag of labels3){const g=assembly[tag.group];if(!g.visible||(tag.detail&&state.view==='overview')||(!tag.detail&&state.view!=='overview'&&tag.group==='exhaust'))continue;const pos=g.localToWorld(tag.p.clone()),q=projectPoint(pos);if(q[2]<-1||q[2]>1||q[0]<-30||q[0]>W+30)continue;ctx.font='12px system-ui';const w=ctx.measureText(tag.text).width+16;let x=Math.max(w/2+8,Math.min(W-w/2-8,q[0])),y=Math.max(19,Math.min(H-35,q[1]+tag.dy));for(let j=0;j<5&&used.some(b=>Math.abs(b.x-x)<(w+b.w)/2+4&&Math.abs(b.y-y)<25);j++)y+=26;if(y>H-30)continue;used.push({x,y,w});ctx.strokeStyle=tag.color+'99';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(q[0],q[1]);ctx.lineTo(x,y);ctx.stroke();ctx.fillStyle='#0a1726e8';ctx.fillRect(x-w/2,y-12,w,25);ctx.fillStyle=tag.color;ctx.textAlign='center';ctx.fillText(tag.text,x,y+4)}}
function draw(){const r=canvas.getBoundingClientRect();if(r.width<1||r.height<1)return;W=r.width;H=r.height;if(renderer&&(canvas.clientWidth!==W||renderer.domElement.width!==Math.round(W*renderer.getPixelRatio())||renderer.domElement.height!==Math.round(H*renderer.getPixelRatio())))renderer.setSize(W,H,false);const dpr=Math.min(window.devicePixelRatio||1,2);if(overlay.width!==Math.round(W*dpr)||overlay.height!==Math.round(H*dpr)){overlay.width=Math.round(W*dpr);overlay.height=Math.round(H*dpr)}ctx.setTransform(dpr,0,0,dpr,0,0);
 animateAssembly();glCamera.aspect=W/H;const fitWidth={converter:4.6,overview:11.5,clutch:3.5,engine:5.4,transmission:3.8,drivetrain:5.1,exhaust:5.2}[state.view],fitHeight={converter:3.0,overview:5.2,clutch:2.6,engine:3.8,transmission:2.8,drivetrain:3.5,exhaust:3.7}[state.view];const dist=Math.max(fitHeight,fitWidth/glCamera.aspect)/(2*Math.tan(glCamera.fov*Math.PI/360))/camera.zoom*(1+state.explode/100*.12);const target=V(focus);if(state.view==='exhaust')target.z+=state.explode/100*.9;glCamera.position.set(target.x+Math.sin(camera.yaw)*Math.cos(camera.pitch)*dist,target.y+Math.sin(camera.pitch)*dist,target.z+Math.cos(camera.yaw)*Math.cos(camera.pitch)*dist);glCamera.lookAt(target);glCamera.updateProjectionMatrix();glCamera.updateMatrixWorld();world.updateMatrixWorld(true);if(renderer&&!renderFailure)renderer.render(world,glCamera);drawLabels();}
function pickComponent(x,y){raycaster.setFromCamera(new T.Vector2(x/W*2-1,1-y/H*2),glCamera);const hits=raycaster.intersectObjects(Object.values(assembly),true);for(const hit of hits){let o=hit.object,shown=true,group='';while(o){if(!o.visible)shown=false;if(o.userData.subsystem)group=o.userData.subsystem;o=o.parent}if(shown&&group&&group!=='overview'){setView(group);return}}}

let pointers=new Map(),startPointer=null,moved=false,pinchDist=0;
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);startPointer=[e.clientX,e.clientY];moved=false;if(pointers.size===2){let a=[...pointers.values()];pinchDist=Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1])}};
canvas.onpointermove=e=>{if(!pointers.has(e.pointerId))return;let old=pointers.get(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);if(pointers.size===2){let a=[...pointers.values()],d=Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1]);if(pinchDist)camera.zoom=Math.max(.5,Math.min(2.5,camera.zoom*d/pinchDist));pinchDist=d;moved=true}else{camera.yaw+=(e.clientX-old[0])*.008;camera.pitch=Math.max(.08,Math.min(1.38,camera.pitch+(e.clientY-old[1])*.006));if(startPointer&&Math.hypot(e.clientX-startPointer[0],e.clientY-startPointer[1])>5)moved=true}};
function inside(x,y,pts){let ins=false;for(let i=0,j=pts.length-1;i<pts.length;j=i++){let a=pts[i],b=pts[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])ins=!ins}return ins}
canvas.onpointerup=e=>{pointers.delete(e.pointerId);if(!moved&&state.view==='overview'){let r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;pickComponent(x,y)}pinchDist=0};canvas.onpointercancel=e=>{pointers.delete(e.pointerId);pinchDist=0};
canvas.addEventListener('wheel',e=>{e.preventDefault();camera.zoom=Math.max(.5,Math.min(2.5,camera.zoom*Math.exp(-e.deltaY*.001)))},{passive:false});canvas.onkeydown=e=>{let handled=true;if(e.key==='ArrowLeft')camera.yaw-=.1;else if(e.key==='ArrowRight')camera.yaw+=.1;else if(e.key==='ArrowUp')camera.pitch=Math.min(1.38,camera.pitch+.1);else if(e.key==='ArrowDown')camera.pitch=Math.max(.08,camera.pitch-.1);else if(e.key==='+'||e.key==='=')camera.zoom=Math.min(2.5,camera.zoom*1.1);else if(e.key==='-')camera.zoom=Math.max(.5,camera.zoom/1.1);else handled=false;if(handled)e.preventDefault()};
