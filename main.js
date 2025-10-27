
// ========== MapaMania — v1.1: Cenários Melhorados ==========
const USERS_KEY = "mapamania_users";
const SESSION_KEY = "mapamania_session";
const SAVE_KEY = "mapamania_save";

const REGIONS = [
  { id:"norte",       nome:"Região Norte"       },
  { id:"nordeste",    nome:"Região Nordeste"    },
  { id:"centro_oeste",nome:"Região Centro-Oeste"},
  { id:"sudeste",     nome:"Região Sudeste"     },
  { id:"sul",         nome:"Região Sul"         },
];

// === UI ===
const el = (id)=>document.getElementById(id);
const menu = el("menu"), hud = el("hud"), cvs = el("game"), ctx = cvs.getContext("2d");
const quiz = el("quiz"), modal = el("modal");
const btnLogin=el("btn_login"), btnReg=el("btn_register"), btnPlay=el("btn_play"), btnReset=el("btn_reset");
const statusP=el("status"), hudUser=el("hud-user"), hudLevel=el("hud-level"), hudScore=el("hud-score"), hudLives=el("hud-lives");
const qBody=el("quiz-body"), qNext=el("quiz-next"), qTitle=el("quiz-title"), qProgress=el("quiz-progress");

// === Estado ===
let gameState="menu", levelIndex=0, player=null, obstacles=[], score=0, lives=3, frame=0, lastSpawn=0, levelTimer=0;

// === Auth / Save ===
function loadUsers(){ return JSON.parse(localStorage.getItem(USERS_KEY)||"{}"); }
function saveUsers(db){ localStorage.setItem(USERS_KEY, JSON.stringify(db)); }
function sessionUser(){ return localStorage.getItem(SESSION_KEY); }
function setSession(u){ if(u) localStorage.setItem(SESSION_KEY,u); else localStorage.removeItem(SESSION_KEY); }
function loadSave(u){ const all = JSON.parse(localStorage.getItem(SAVE_KEY)||"{}"); return all[u]||{level:0}; }
function writeSave(u,data){ const all = JSON.parse(localStorage.getItem(SAVE_KEY)||"{}"); all[u]=data; localStorage.setItem(SAVE_KEY, JSON.stringify(all)); }

btnLogin.onclick=()=>{
  const u = el("login_user").value.trim(), p = el("login_pass").value;
  const db = loadUsers();
  if(!db[u]){ statusP.textContent="Usuário não encontrado."; return; }
  if(db[u].pass!==p){ statusP.textContent="Senha incorreta."; return; }
  setSession(u); statusP.textContent="Login ok!"; btnPlay.disabled=false;
};
btnReg.onclick=()=>{
  const u = el("reg_user").value.trim(), p = el("reg_pass").value;
  if(!u||!p){ statusP.textContent="Preencha usuário e senha."; return; }
  const db = loadUsers(); if(db[u]){ statusP.textContent="Usuário já existe."; return; }
  db[u]={pass:p,created:Date.now()}; saveUsers(db); setSession(u); statusP.textContent="Conta criada e logada!"; btnPlay.disabled=false;
};
btnReset.onclick=()=>{ setSession(null); btnPlay.disabled=true; statusP.textContent="Sessão encerrada."; };

btnPlay.onclick=()=>{
  const u=sessionUser(); if(!u){ statusP.textContent="Faça login primeiro."; return; }
  const save=loadSave(u); levelIndex=Math.min(save.level||0, REGIONS.length-1);
  menu.classList.add("hidden"); hud.classList.remove("hidden"); cvs.classList.remove("hidden");
  score=0; lives=3; startLevel(levelIndex); gameState="run"; loop();
};

// === Util ===
const R=(a,b)=>Math.random()*(b-a)+a;
const clamp=(v,mi,ma)=>Math.max(mi,Math.min(ma,v));

// === Fundo por região (agora detalhado com parallax, nuvens, partículas) ===
function drawSkyGradient(colors){
  const g=ctx.createLinearGradient(0,0,0,cvs.height);
  g.addColorStop(0,colors[0]); g.addColorStop(1,colors[1]);
  ctx.fillStyle=g; ctx.fillRect(0,0,cvs.width,cvs.height);
}
function drawClouds(speed=1, alpha=0.15){
  ctx.fillStyle=`rgba(255,255,255,${alpha})`;
  for(let i=0;i<10;i++){
    const x=((frame*speed)+(i*180))%cvs.width - cvs.width;
    const y=70 + (i%5)*34 + Math.sin((frame*0.01)+i)*8;
    ctx.beginPath(); ctx.ellipse(x, y, 90, 22, 0, 0, Math.PI*2); ctx.fill();
  }
}
function drawBirds(amount=3, color="rgba(0,0,0,0.35)"){
  ctx.strokeStyle=color; ctx.lineWidth=2;
  for(let i=0;i<amount;i++){
    const x=((frame*1.5)+(i*300))% (cvs.width+200) - 100;
    const y=100 + (i%3)*28 + Math.sin((frame*0.03)+i)*6;
    ctx.beginPath();
    ctx.moveTo(x,y); ctx.quadraticCurveTo(x+8,y-6,x+16,y);
    ctx.moveTo(x+16,y); ctx.quadraticCurveTo(x+24,y-6,x+32,y);
    ctx.stroke();
  }
}
function drawGroundStrip(color="#4a7a56"){
  ctx.fillStyle=color; ctx.fillRect(0, cvs.height*0.78, cvs.width, cvs.height*0.22);
  ctx.fillStyle="rgba(0,0,0,0.12)"; ctx.fillRect(0, cvs.height*0.78, cvs.width, 2);
}
function drawParallaxHills(color1, color2, offset){
  ctx.fillStyle=color1;
  ctx.beginPath();
  ctx.moveTo(0,cvs.height*0.7);
  for(let x=0;x<=cvs.width;x+=40){ ctx.lineTo(x, cvs.height*0.7 + Math.sin((x+frame*0.2+offset)*0.01)*14); }
  ctx.lineTo(cvs.width,cvs.height); ctx.lineTo(0,cvs.height); ctx.closePath(); ctx.fill();
  ctx.fillStyle=color2;
  ctx.beginPath();
  ctx.moveTo(0,cvs.height*0.75);
  for(let x=0;x<=cvs.width;x+=30){ ctx.lineTo(x, cvs.height*0.75 + Math.sin((x+frame*0.4+offset)*0.013)*10); }
  ctx.lineTo(cvs.width,cvs.height); ctx.lineTo(0,cvs.height); ctx.closePath(); ctx.fill();
}

function drawRegionBackground(regionId){
  if(regionId==="norte"){
    drawSkyGradient(["#6fc1ff","#c6efff"]);
    drawClouds(1.2,0.15); drawParallaxHills("rgba(40,100,70,0.7)","rgba(50,130,90,0.7)",0);
    // Rio
    ctx.fillStyle="rgba(60,150,210,0.35)"; ctx.beginPath();
    ctx.moveTo(0,cvs.height*0.78); ctx.bezierCurveTo(cvs.width*0.2,cvs.height*0.7, cvs.width*0.4,cvs.height*0.88, cvs.width*0.6,cvs.height*0.78);
    ctx.lineTo(0,cvs.height); ctx.closePath(); ctx.fill();
    drawGroundStrip("#3f6e4c"); drawBirds(3,"rgba(0,0,0,0.3)");
  }else if(regionId==="nordeste"){
    drawSkyGradient(["#ffd27e","#fff0c4"]);
    drawClouds(0.8,0.18);
    // Mar e praia
    ctx.fillStyle="rgba(70,160,220,0.35)"; ctx.fillRect(0,cvs.height*0.74,cvs.width*0.5, 14);
    drawGroundStrip("#c4a265"); // areia/solo
    // Coqueiros de fundo
    ctx.fillStyle="rgba(36,128,56,0.6)";
    for(let i=0;i<4;i++){
      const x=(i*180+ (frame*0.2)%200)-40;
      ctx.fillRect(x,cvs.height*0.62,6,70);
      ctx.beginPath(); ctx.moveTo(x-24,cvs.height*0.62); ctx.quadraticCurveTo(x+3,cvs.height*0.55,x+30,cvs.height*0.62); ctx.fill();
    }
  }else if(regionId==="centro_oeste"){
    drawSkyGradient(["#87d6ff","#cfefff"]);
    drawClouds(1.0,0.15); drawParallaxHills("rgba(70,140,80,0.5)","rgba(90,160,90,0.6)",30);
    // Lago
    ctx.fillStyle="rgba(90,158,220,0.25)"; ctx.beginPath();
    ctx.ellipse(cvs.width*0.7, cvs.height*0.8, 140, 24, 0, 0, Math.PI*2); ctx.fill();
    drawGroundStrip("#6c8c52"); drawBirds(4,"rgba(0,0,0,0.35)");
  }else if(regionId==="sudeste"){
    drawSkyGradient(["#7fb0e0","#bfdaf2"]); drawClouds(1.1,0.14);
    // Serra + cidade
    drawParallaxHills("rgba(70,90,110,0.5)","rgba(90,110,130,0.5)",60);
    ctx.fillStyle="rgba(80,82,110,0.6)";
    for(let x=20;x<cvs.width;x+=70){ ctx.fillRect(x,cvs.height*0.7, 28, 28 + (x%3)*6); }
    drawGroundStrip("#64707a");
  }else if(regionId==="sul"){
    drawSkyGradient(["#a8cfe4","#dcebf4"]); drawClouds(0.9,0.16);
    drawParallaxHills("rgba(60,90,80,0.55)","rgba(70,110,95,0.55)",90);
    // Araucárias simples
    ctx.fillStyle="rgba(46,100,72,0.7)";
    for(let i=0;i<5;i++){
      const x=(i*180 + (frame*0.5)%200)-40, y=cvs.height*0.64;
      ctx.fillRect(x,y,8,70);
      ctx.beginPath(); ctx.moveTo(x-24,y+10); ctx.lineTo(x+4,y-8); ctx.lineTo(x+32,y+10); ctx.closePath(); ctx.fill();
    }
    drawGroundStrip("#5a7a63");
  }
}

// === Personagem (Caramelo) com cores e sombra melhoradas ===
const DOG={w:74,h:60};
function drawDog(x,y,anim,t){
  // sombra
  ctx.fillStyle="rgba(0,0,0,0.28)";
  ctx.beginPath(); ctx.ellipse(x+36,y-6,20,6,0,0,Math.PI*2); ctx.fill();
  // corpo
  const base="#d2a673", dark="#a77f55";
  ctx.fillStyle=base; ctx.strokeStyle="#62462f"; ctx.lineWidth=2;
  ctx.beginPath(); ctx.roundRect(x+12,y-38,40,24,10); ctx.fill(); ctx.stroke();
  // cabeça
  ctx.beginPath(); ctx.ellipse(x+30,y-48,16,14,0,0,Math.PI*2); ctx.fill(); ctx.stroke();
  // orelha
  ctx.fillStyle=dark; ctx.beginPath(); ctx.moveTo(x+20,y-52); ctx.quadraticCurveTo(x+16,y-44,x+24,y-42); ctx.closePath(); ctx.fill();
  // olhos e focinho
  ctx.fillStyle="#222"; ctx.beginPath(); ctx.arc(x+26,y-50,2,0,Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.arc(x+34,y-50,2,0,Math.PI*2); ctx.fill();
  ctx.fillStyle="#5b4433"; ctx.beginPath(); ctx.arc(x+30,y-46,3,0,Math.PI*2); ctx.fill();
  // patas (leve oscilação)
  ctx.fillStyle=dark;
  const off=((t>>2)&3)-1; // -1..2
  ctx.fillRect(x+18,y-14+off,8,12); ctx.fillRect(x+36,y-14-off,8,12);
}

// === Obstáculos ===
function spawnObstacle(regionId){
  const g=cvs.height*0.78;
  if(regionId==="norte"){
    obstacles.push({type:"tronco",x:cvs.width+20,y:g-18,w:60,h:18,vx:-6});
  }else if(regionId==="nordeste"){
    obstacles.push({type:"coco",x:R(80,cvs.width-80),y:-20,r:12,vx:R(-0.6,0.6),vy:R(2,3.5),g:0.22});
  }else if(regionId==="centro_oeste"){
    const dir=Math.random()<0.5?-1:1;
    obstacles.push({type:"bicho",x:dir<0?cvs.width+40:-40,y:g-20,w:46,h:18,vx:dir*R(3,4.5)});
  }else if(regionId==="sudeste"){
    obstacles.push({type:"caixa",x:cvs.width+20,y:g-22,w:30,h:22,vx:-7,vy:0});
  }else if(regionId==="sul"){
    obstacles.push({type:"neve",x:cvs.width+20,y:R(-10,40),r:R(10,16),vx:R(-4,-2.5),vy:R(1.2,2.0)});
  }
}

function updateObstacles(){
  const g=cvs.height*0.78;
  for(const o of obstacles){
    if(o.type==="tronco"||o.type==="bicho"){
      o.x += o.vx;
    }else if(o.type==="coco"){
      o.x += o.vx; o.vy += o.g; o.y += o.vy;
      if(o.y>g-o.r){ o.y=g-o.r; o.vy*=-0.45; o.vx*=0.96; if(Math.abs(o.vy)<0.6) o.vy=0; }
    }else if(o.type==="caixa"){
      o.x += o.vx; o.vy += 0.35; o.y += o.vy;
      if(o.y>g-o.h){ o.y=g-o.h; o.vy*=-0.35; }
    }else if(o.type==="neve"){
      o.x += o.vx; o.y += o.vy;
    }
  }
  obstacles=obstacles.filter(o=> o.x>-100 && o.x<cvs.width+100 && o.y<cvs.height+60);
}

function drawObstacles(){
  for(const o of obstacles){
    if(o.type==="tronco"){
      // madeira com sobreamento
      ctx.fillStyle="#7a5335"; ctx.strokeStyle="#4b3322"; ctx.lineWidth=2;
      ctx.beginPath(); ctx.roundRect(o.x,o.y,o.w,o.h,6); ctx.fill(); ctx.stroke();
      ctx.strokeStyle="rgba(255,255,255,0.2)"; ctx.beginPath(); ctx.moveTo(o.x+6,o.y+o.h/2); ctx.lineTo(o.x+o.w-6,o.y+o.h/2); ctx.stroke();
    }else if(o.type==="coco"){
      const g=ctx.createRadialGradient(o.x-3,o.y-3,3,o.x,o.y,o.r);
      g.addColorStop(0,"#6b4c2f"); g.addColorStop(1,"#3e2a18"); ctx.fillStyle=g;
      ctx.beginPath(); ctx.arc(o.x,o.y,o.r,0,Math.PI*2); ctx.fill();
    }else if(o.type==="bicho"){
      ctx.fillStyle="#8c6f52"; ctx.strokeStyle="#5d4632"; ctx.lineWidth=2;
      ctx.beginPath(); ctx.ellipse(o.x+o.w/2, o.y+o.h/2, o.w/2, o.h/2, 0, 0, Math.PI*2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(o.x+o.w*0.82, o.y+o.h*0.35, 8, 6, 0, 0, Math.PI*2); ctx.fill(); ctx.stroke();
      ctx.fillStyle="#222"; ctx.beginPath(); ctx.arc(o.x+o.w*0.86, o.y+o.h*0.35, 2, 0, Math.PI*2); ctx.fill();
    }else if(o.type==="caixa"){
      ctx.fillStyle="#a37a4f"; ctx.strokeStyle="#6a5036"; ctx.lineWidth=2;
      ctx.beginPath(); ctx.roundRect(o.x,o.y,o.w,o.h,5); ctx.fill(); ctx.stroke();
      ctx.strokeStyle="rgba(0,0,0,0.2)"; ctx.beginPath(); ctx.moveTo(o.x+4,o.y+o.h/2); ctx.lineTo(o.x+o.w-4,o.y+o.h/2); ctx.stroke();
    }else if(o.type==="neve"){
      const g=ctx.createRadialGradient(o.x-2,o.y-2,2,o.x,o.y,o.r);
      g.addColorStop(0,"#ffffff"); g.addColorStop(1,"#bcd2e4"); ctx.fillStyle=g;
      ctx.beginPath(); ctx.arc(o.x,o.y,o.r,0,Math.PI*2); ctx.fill();
    }
  }
}

// === Colisão ===
function collides(o){
  const pb = {x: player.x+10, y: player.y-46, w: 44, h: 32};
  function rects(r1,r2){ return !(r2.x>r1.x+r1.w || r2.x+r2.w<r1.x || r2.y>r1.y+r1.h || r2.y+r2.h<r1.y); }
  function circleRect(cx,cy,cr, r){
    const tx = Math.max(r.x, Math.min(cx, r.x+r.w));
    const ty = Math.max(r.y, Math.min(cy, r.y+r.h));
    const dx = cx-tx, dy = cy-ty;
    return (dx*dx+dy*dy) <= cr*cr;
  }
  if(o.type==="coco"||o.type==="neve"){
    return circleRect(o.x,o.y,o.r,pb);
  }
  return rects(pb,{x:o.x,y:o.y,w:o.w,h:o.h});
}

// === Entrada ===
document.addEventListener("keydown",(e)=>{
  if(gameState==="run"){
    if(e.code==="Space"||e.code==="ArrowUp"){
      if(player.onGround){ player.vy=-12; player.onGround=false; }
    }
    if(e.code==="ArrowRight"){ player.x=Math.min(player.x+8, 780); }
    if(e.code==="ArrowLeft"){ player.x=Math.max(player.x-8, 40); }
  }
});

// === Fase ===
function startLevel(i){
  const region=REGIONS[i];
  hudUser.textContent="Jogador: "+(sessionUser()||"");
  hudLevel.textContent="Fase: "+region.nome;
  hudScore.textContent=score; hudLives.textContent=lives;
  obstacles=[]; player={x:120,y:cvs.height*0.78,vy:0,onGround:true};
  showModal("Missão","Desvie dos obstáculos por 25 segundos!",[{label:"Começar",action:()=>{hideModal();}}]);
  gameState="run"; levelTimer=25*60; frame=0; lastSpawn=0;
}

function showModal(title,text,buttons=[{label:"OK",action:hideModal}]){
  modal.innerHTML=`<h2>${title}</h2><p>${text}</p>`+buttons.map((b,i)=>`<button data-i="${i}" class="primary">${b.label}</button>`).join(" ");
  modal.classList.remove("hidden"); modal.querySelectorAll("button").forEach((btn,i)=> btn.onclick=buttons[i].action);
}
function hideModal(){ modal.classList.add("hidden"); }

// === Loop ===
function update(){
  if(gameState!=="run") return;
  frame++; levelTimer--;

  const rid = REGIONS[levelIndex].id;
  const gap = (rid==="sudeste")? 45 : (rid==="nordeste"? 55 : 70);
  if(frame-lastSpawn > gap + Math.random()*40){
    spawnObstacle(rid); lastSpawn=frame;
  }

  player.vy += 0.6; player.y += player.vy;
  if(player.y>=cvs.height*0.78){ player.y=cvs.height*0.78; player.vy=0; player.onGround=true; }
  else { player.onGround=false; }

  updateObstacles();

  for(const o of [...obstacles]){
    if(collides(o)){
      obstacles=obstacles.filter(k=>k!==o);
      lives--; hudLives.textContent=lives;
      if(lives<=0){
        showModal("Você perdeu","Tente novamente a fase.",[{label:"Reiniciar",action:()=>{hideModal(); lives=3; startLevel(levelIndex);}}]);
        gameState="menu_pause"; return;
      }
    }
  }

  if(frame%15===0){ score++; hudScore.textContent=score; }

  if(levelTimer<=0){
    gameState="quiz";
    startQuiz(REGIONS[levelIndex].id);
  }
}

function draw(){
  ctx.clearRect(0,0,cvs.width,cvs.height);
  drawRegionBackground(REGIONS[levelIndex].id);
  drawObstacles();
  drawDog(player.x, player.y, "run", frame);
}

function loop(){ if(gameState==="run"){ update(); draw(); } else if(gameState==="menu_pause"){ draw(); } requestAnimationFrame(loop); }

// === Quiz ===
let quizRegion=null, quizQs=[], quizIndex=0, quizHits=0, selected=-1;

function startQuiz(regionId){
  quizRegion=regionId;
  quiz.classList.remove("hidden");
  const pool=window.QUESTION_BANK[regionId]||[];
  quizQs=pool.slice().sort(()=>Math.random()-0.5).slice(0,5);
  quizIndex=0; quizHits=0; selected=-1;
  qTitle.textContent="Quiz - "+REGIONS.find(r=>r.id===regionId).nome;
  renderQuestion();
}

function renderQuestion(){
  qBody.innerHTML="";
  const item=quizQs[quizIndex];
  const qDiv=document.createElement("div"); qDiv.className="q"; qDiv.innerHTML=`<b>${quizIndex+1}.</b> ${item.q}`;
  qBody.appendChild(qDiv);
  item.a.forEach((opt,i)=>{
    const o=document.createElement("div"); o.className="opt"; o.textContent=opt;
    o.onclick=()=>{ selected=i; document.querySelectorAll(".opt").forEach(e=>e.style.outline=""); o.style.outline="2px solid #3a66ff"; };
    qBody.appendChild(o);
  });
  qProgress.textContent=`Pergunta ${quizIndex+1} de ${quizQs.length}`;
}

qNext.onclick=()=>{
  const item=quizQs[quizIndex];
  if(selected===-1){ alert("Selecione uma alternativa."); return; }
  if(selected===item.c){ quizHits++; }
  quizIndex++;
  if(quizIndex>=quizQs.length){ finishQuiz(); } else { selected=-1; renderQuestion(); }
};

function finishQuiz(){
  quiz.classList.add("hidden");
  const passed=quizHits>=3;
  const msg=`Você acertou ${quizHits} de ${quizQs.length}.`+(passed?" Parabéns, avançando!":" Precisa de 3 acertos para passar.");
  showModal("Resultado do Quiz", msg, [
    {label: passed? "Seguir":"Tentar a Fase Novamente", action: ()=>{
      hideModal();
      if(passed){
        levelIndex++;
        const u=sessionUser();
        if(u){ const sv=loadSave(u); sv.level=Math.max(sv.level||0, levelIndex); writeSave(u, sv); }
        if(levelIndex>=REGIONS.length){
          showModal("Concluído!","Você concluiu todas as regiões. Parabéns!",[{label:"Voltar ao Menu", action: ()=>{ hideModal(); resetToMenu(); }}]);
          gameState="menu_pause"; return;
        }
        startLevel(levelIndex);
      }else{
        lives=3; startLevel(levelIndex);
      }
    }}
  ]);
  gameState="menu_pause";
}

function resetToMenu(){
  menu.classList.remove("hidden"); hud.classList.add("hidden"); cvs.classList.add("hidden"); quiz.classList.add("hidden"); modal.classList.add("hidden"); gameState="menu";
}

// init
statusP.textContent = sessionUser()? "Pronto para jogar." : "Crie uma conta ou faça login."; if(sessionUser()) btnPlay.disabled=false;
