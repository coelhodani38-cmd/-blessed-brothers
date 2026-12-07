(function(){
  // ====== CONFIGURAÇÃO DO SUPABASE (cole os dois valores do seu projeto) ======
  var SUPABASE_URL='https://iptfcltdgvdhesvjxvdb.supabase.co';
  var SUPABASE_KEY='sb_publishable_pHGnTeBe_MN1JQvOrVljBg_OV91e9JH';
  // ===========================================================================

  var WD=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
  var MES=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  var DAYS=[1,3,5];
  function $(i){return document.getElementById(i);}
  var listEl=$('list'), nameEl=$('name'), noteEl=$('note');
  var sb=null, uid=null, isProf=false, ready=false, filtersReady=false, msg='';
  var mine={}, rows=[];

  $('yr').textContent=new Date().getFullYear();
  function pad(n){return String(n).padStart(2,'0');}
  function iso(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
  function label(k){var p=k.split('-');var d=new Date(+p[0],+p[1]-1,+p[2]);return WD[d.getDay()]+', '+p[2]+'/'+p[1]+'/'+p[0];}
  function sessions(){
    var out=[], now=new Date();
    for(var i=0;i<21 && out.length<6;i++){
      var x=new Date(now.getFullYear(),now.getMonth(),now.getDate()+i);
      if(DAYS.indexOf(x.getDay())<0) continue;
      if(i===0 && now.getHours()>=21) continue;
      out.push(x);
    }
    return out;
  }
  function store(k,v){try{localStorage.setItem(k,v)}catch(e){}}
  function load(k){try{return localStorage.getItem(k)||''}catch(e){return ''}}
  nameEl.value=load('bb-name');
  nameEl.addEventListener('input',function(){store('bb-name',nameEl.value);});

  function configured(){return SUPABASE_URL.indexOf('http')===0 && SUPABASE_KEY.length>20 && window.supabase;}
  function setNote(){
    if(msg){noteEl.textContent=msg;return;}
    if(!ready){noteEl.textContent='';return;}
    noteEl.textContent=isProf?'Você entrou como professor: o painel mais abaixo mostra os alunos de cada treino.':'Sua confirmação chega direto ao professor.';
  }
  function setMsg(t){msg=t;setNote();}

  async function ensureSession(){
    var s=await sb.auth.getSession();
    if(s.data && s.data.session){uid=s.data.session.user.id;return;}
    var r=await sb.auth.signInAnonymously();
    if(r.error) throw r.error;
    uid=r.data.user.id;
  }
  async function checkTeacher(){
    var t=await sb.from('teachers').select('user_id').maybeSingle();
    isProf=!!(t && t.data);
  }
  async function refresh(){
    if(!sb||!uid) return;
    try{
      var all=[], from=0, size=1000;
      for(;;){
        var r=await sb.from('checkins').select('user_id,day,name').order('day',{ascending:false}).range(from,from+size-1);
        if(r.error) throw r.error;
        var d=r.data||[]; all=all.concat(d);
        if(d.length<size) break;
        from+=size;
      }
      rows=all.map(function(x){return {date:x.day,name:x.name||'Sem nome',_id:x.user_id};});
      mine={};
      rows.forEach(function(r){if(r._id===uid) mine[r.date]=true;});
      if(!nameEl.value){
        var own=rows.filter(function(r){return r._id===uid;})[0];
        if(own){nameEl.value=own.name;store('bb-name',own.name);}
      }
      msg=''; setNote(); renderAll();
    }catch(e){setMsg('Não foi possível carregar agora. Tente de novo em instantes.');}
  }

  function renderStudent(){
    listEl.textContent='';
    sessions().forEach(function(d){
      var key=iso(d), on=!!mine[key];
      var card=document.createElement('div'); card.className='card'+(on?' on':'');
      var left=document.createElement('div');
      var t=document.createElement('div'); t.className='d';
      t.textContent=WD[d.getDay()]+', '+pad(d.getDate())+'/'+pad(d.getMonth()+1);
      var m=document.createElement('div'); m.className='meta'+(on?' ok':'');
      m.textContent=on?'Presença confirmada ✓':'19:30';
      left.appendChild(t); left.appendChild(m);
      var b=document.createElement('button'); b.className='btn sm'+(on?' out':'');
      b.textContent=on?'Cancelar':'Eu vou!';
      b.onclick=function(){toggle(key);};
      card.appendChild(left); card.appendChild(b);
      listEl.appendChild(card);
    });
  }

  async function toggle(key){
    if(!sb){setMsg('O site ainda está sendo configurado.');return;}
    var on=!!mine[key], nm=nameEl.value.trim();
    if(!on && !nm){nameEl.focus();nameEl.placeholder='Digite seu nome primeiro';return;}
    if(on) delete mine[key]; else mine[key]=true;
    renderAll();
    try{
      await ensureSession();
      var r;
      if(on) r=await sb.from('checkins').delete().eq('user_id',uid).eq('day',key);
      else r=await sb.from('checkins').upsert({user_id:uid,day:key,name:nm},{onConflict:'user_id,day'});
      if(r.error) throw r.error;
      setMsg('');
      refresh();
    }catch(e){
      if(on) mine[key]=true; else delete mine[key];
      renderAll();
      setMsg('Não deu para salvar agora. Tente de novo.');
    }
  }

  nameEl.addEventListener('change',async function(){
    var nm=nameEl.value.trim();
    if(!sb||!uid||!nm||!Object.keys(mine).length) return;
    try{await sb.from('checkins').update({name:nm}).eq('user_id',uid);}catch(e){}
  });

  function fill(sel,opts,def){
    var cur=sel.value||def;
    sel.textContent='';
    opts.forEach(function(o){var e=document.createElement('option');e.value=o[0];e.textContent=o[1];sel.appendChild(e);});
    sel.value=cur;
    if(sel.value!==cur) sel.value=opts[0][0];
  }
  function count(map,key){map[key]=(map[key]||0)+1;}

  async function removeRow(r){
    if(!isProf||!sb) return;
    try{await sb.from('checkins').delete().eq('user_id',r._id).eq('day',r.date);}catch(e){}
    refresh();
  }

  function renderProf(){
    var sec=$('prof');
    if(!isProf){sec.style.display='none';return;}
    sec.style.display='block';
    var now=new Date(), today=iso(now), nx=iso(sessions()[0]);
    var byDate={}; rows.forEach(function(r){count(byDate,r.date);});
    $('kNext').textContent=byDate[nx]||0;
    $('kToday').textContent=byDate[today]||0;

    var years={}; years[String(now.getFullYear())]=1;
    rows.forEach(function(r){years[r.date.slice(0,4)]=1;});
    var yopts=[['all','Todos os anos']].concat(Object.keys(years).sort().reverse().map(function(y){return [y,y];}));
    var mopts=[['all','Todos os meses']].concat(MES.map(function(m,i){return [pad(i+1),m];}));
    var yDef=String(now.getFullYear()), mDef=pad(now.getMonth()+1);
    if(!filtersReady){
      fill($('fYear'),yopts,yDef); fill($('fMonth'),mopts,mDef);
      $('fYear').value=yDef; $('fMonth').value=mDef;
      $('fYear').onchange=renderProf; $('fMonth').onchange=renderProf;
      filtersReady=true;
    } else { fill($('fYear'),yopts,yDef); fill($('fMonth'),mopts,mDef); }

    var yr=$('fYear').value, mo=$('fMonth').value;
    var per=rows.filter(function(r){
      return (yr==='all'||r.date.slice(0,4)===yr)&&(mo==='all'||r.date.slice(5,7)===mo);
    });
    var pd={}; per.forEach(function(r){(pd[r.date]=pd[r.date]||[]).push(r);});
    var dates=Object.keys(pd).sort().reverse();
    var mx=0; dates.forEach(function(k){if(pd[k].length>mx)mx=pd[k].length;});
    $('kPer').textContent=per.length;
    $('kDays').textContent=dates.length;
    $('kAvg').textContent=dates.length?(per.length/dates.length).toFixed(1).replace('.',','):'0';
    $('kMax').textContent=mx;

    var sum=$('sum'); sum.textContent='';
    var pm={}; dates.forEach(function(k){var ym=k.slice(0,7);var o=pm[ym]||(pm[ym]={p:0,d:0});o.p+=pd[k].length;o.d+=1;});
    var yms=Object.keys(pm).sort().reverse();
    if(!yms.length){sum.textContent='Sem presenças neste período.';}
    yms.forEach(function(ym){
      var l=document.createElement('div'); l.className='line';
      var a=document.createElement('span'); a.textContent=MES[+ym.slice(5,7)-1]+' de '+ym.slice(0,4)+' · '+pm[ym].d+(pm[ym].d===1?' treino':' treinos');
      var t=document.createElement('span'); t.className='tot'; t.textContent=pm[ym].p+(pm[ym].p===1?' presença':' presenças');
      l.appendChild(a); l.appendChild(t); sum.appendChild(l);
    });

    var rank=$('rank'); rank.textContent='';
    var pn={}, shown={};
    per.forEach(function(r){var k=r.name.trim().toLowerCase();count(pn,k);if(!shown[k])shown[k]=r.name;});
    var top=Object.keys(pn).sort(function(a,b){return pn[b]-pn[a];}).slice(0,5);
    if(!top.length){rank.textContent='Sem presenças neste período.';}
    top.forEach(function(k,i){
      var l=document.createElement('div'); l.className='line';
      var a=document.createElement('span'); a.textContent=(i+1)+'. '+shown[k];
      var t=document.createElement('span'); t.className='tot'; t.textContent=pn[k]+(pn[k]===1?' treino':' treinos');
      l.appendChild(a); l.appendChild(t); rank.appendChild(l);
    });

    var h=$('hist'); h.textContent='';
    if(!dates.length){h.textContent='Sem presenças neste período.';}
    dates.forEach(function(k){
      var box=document.createElement('div'); box.className='hist';
      var row=document.createElement('div'); row.className='row';
      var a=document.createElement('span'); a.textContent=label(k)+(k===today?' (hoje)':'');
      var t=document.createElement('span'); t.className='tot'; t.textContent=pd[k].length+(pd[k].length===1?' aluno':' alunos');
      row.appendChild(a); row.appendChild(t); box.appendChild(row);
      var n=document.createElement('div'); n.className='names';
      pd[k].forEach(function(r){
        var c=document.createElement('span'); c.className='chip';
        var s=document.createElement('span'); s.textContent=r.name; c.appendChild(s);
        var x=document.createElement('button'); x.textContent='×'; x.title='Remover'; x.setAttribute('aria-label','Remover '+r.name);
        x.onclick=function(){removeRow(r);};
        c.appendChild(x); n.appendChild(c);
      });
      box.appendChild(n); h.appendChild(box);
    });

    var q=$('qr');
    if(!q.firstChild && window.qrcode){
      try{var g=qrcode(0,'M'); g.addData(location.origin+location.pathname); g.make(); q.innerHTML=g.createSvgTag(4);}catch(e){}
    }
  }

  function renderAll(){renderStudent();renderProf();}

  // ---- Área do professor (login) ----
  function updateLoginUI(){
    $('profLink').textContent=isProf?'Sair da área do professor':'Área do professor';
    if(isProf) $('loginBox').style.display='none';
  }
  $('profLink').onclick=async function(e){
    e.preventDefault();
    if(isProf){
      try{await sb.auth.signOut();}catch(x){}
      uid=null; isProf=false; mine={}; rows=[];
      renderAll(); updateLoginUI(); setNote();
      return;
    }
    var b=$('loginBox'); b.style.display=(b.style.display==='block')?'none':'block';
  };
  $('loginBtn').onclick=async function(){
    if(!sb){$('lmsg').textContent='O site ainda está sendo configurado.';return;}
    $('lmsg').textContent='Entrando...';
    try{
      var r=await sb.auth.signInWithPassword({email:$('lemail').value.trim(),password:$('lpass').value});
      if(r.error){$('lmsg').textContent='E-mail ou senha incorretos.';return;}
      uid=r.data.user.id;
      await checkTeacher();
      $('lmsg').textContent=isProf?'':'Esta conta não é de professor.';
      await refresh(); updateLoginUI(); setNote();
      if(isProf) $('prof').scrollIntoView();
    }catch(e){$('lmsg').textContent='Não foi possível entrar agora.';}
  };

  async function start(){
    renderAll();
    if(!configured()){ready=true;msg='O site ainda está sendo configurado.';setNote();return;}
    try{
      sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
      var s=await sb.auth.getSession();
      if(s.data && s.data.session){
        uid=s.data.session.user.id;
        await checkTeacher();
        await refresh();
      }
    }catch(e){msg='Não foi possível conectar agora. Tente de novo em instantes.';}
    ready=true; setNote(); renderAll(); updateLoginUI();
    setInterval(function(){if(isProf && !document.hidden) refresh();},30000);
  }
  start();
})();
