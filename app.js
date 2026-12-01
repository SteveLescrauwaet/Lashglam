(() => {
  'use strict';

  const SUPABASE_URL = 'https://cbgxfacrfcblckrwciuh.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_Twd4c4RPZPLJMiQ4eepx7g_3hCwf2mM';
  const VERSION = '1.21.0';
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });

  const PAYMENTS = [
    { id:'espece', label:'Espèces', icon:'€' },
    { id:'carte_perso', label:'CB Perso', icon:'P' },
    { id:'carte_pro', label:'CB Pro', icon:'PRO' }
  ];

  const DEFAULT_CATALOG = [
    ['Extensions de cils - cil à cil','prestation',40,120,'https://iara.b-cdn.net/9c17613362ec3b376082c3cddd857edf_DpvsnU05Ib-cover.jpg?class=xs',0,false],
    ['REMPLISSAGE - pose cil à cil','prestation',30,120,'https://iara.b-cdn.net/f91df88d3f783621d7d3f3bd14f3e165_DpvsnU05Ib-cover.jpg?class=xs',1,false],
    ['Extensions de cils - pose mixte','prestation',45,135,'https://iara.b-cdn.net/a47413d364352ce4251f52d0f9c81cbe_DpvsnU05Ib-cover.jpg?class=xs',2,false],
    ['REMPLISSAGE - pose mixte','prestation',35,120,'https://iara.b-cdn.net/370c5fd9e8db8a553c959fcc06f31a52_DpvsnU05Ib-cover.jpg?class=xs',3,false],
    ['Extensions de cils - volume russe','prestation',50,135,'https://iara.b-cdn.net/c6dbf372fabee92b7b725191acbeafb5_DpvsnU05Ib-cover.jpg?class=xs',4,false],
    ['REMPLISSAGE - volume russe','prestation',40,120,'https://iara.b-cdn.net/0a1a1f0d2ceb79c7bf4b65dad6588b85_DpvsnU05Ib-cover.jpg?class=xs',5,false],
    ['Rehaussement de cils','prestation',30,75,'https://iara.b-cdn.net/6db8420092706a897e9dffd5246743f1_CATALOGUE%20TAILLE%20540-2.png?class=xs',6,true],
    ['Rehaussement de cils avec teinture','prestation',35,105,'https://iara.b-cdn.net/69e599f5dafa21a230c30e3e713ac60b_5afe2951a2c827189c361e831161da7d.jpg?class=xs',7,true],
    ['Browlift','prestation',25,45,'https://iara.b-cdn.net/48685eb9e1d5e4a427daeb7f5865097b_657c220d8a19177d202581bc17125d74.jpg?class=xs',8,true],
    ['Dépose','prestation',15,20,'https://iara.b-cdn.net/d3b1bd5e6902b508b6b6f441910cdf65_EyelashRemover.jpg?class=xs',9,true]
  ].map(([name,type,price,duration_minutes,image_url,sort_order,is_solo]) => ({name,type,price,duration_minutes,image_url,sort_order,is_solo}));

  const state = {
    pinCode:sessionStorage.getItem('lashglam_pin_code')||'', pinUnlocked:false, ownerId:null, view:'sale', month:new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    catalog:[], clients:[], sales:[], cart:[], catalogTab:'prestation', selectedClientId:null, payment:null, saleDate:toDateInput(new Date()), note:'', manualTotal:null, saleSuccess:'', clientError:null, settingsError:null, loyaltyDiscountPercent:10, busy:false
  };
  const app = document.getElementById('app');
  const euro = n => new Intl.NumberFormat('fr-BE',{style:'currency',currency:'EUR'}).format(Number(n||0));
  const esc = s => String(s??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
  function toDateInput(d){ const x=new Date(d); return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`; }
  function saleHistoryDateTime(s){ const d=new Date(s.sale_date); const encoded=new Date(s.created_at||s.sale_date); const date=new Intl.DateTimeFormat('fr-BE',{day:'2-digit',month:'2-digit',year:'numeric'}).format(d); const time=new Intl.DateTimeFormat('fr-BE',{hour:'2-digit',minute:'2-digit',hour12:false}).format(encoded); return `${date} · ${time}`; }
  function monthLabel(){ return new Intl.DateTimeFormat('fr-BE',{month:'long',year:'numeric'}).format(state.month); }
  function sameMonth(v){ const d=new Date(v); return d.getFullYear()===state.month.getFullYear() && d.getMonth()===state.month.getMonth(); }
  function payInfo(id){ return PAYMENTS.find(p=>p.id===id) || {id,label:id,icon:'?'}; }
  const META_PREFIX='[[BEAUTY_CA_META:';
  function round2(n){ return Math.round((Number(n)||0)*100)/100; }
  function rawSaleTotal(s){ return round2((s.sale_lines||[]).reduce((a,l)=>a+Number(l.unit_price)*Number(l.quantity),0)); }
  function parseSaleNote(note){
    const raw=String(note||'');
    if(!raw.startsWith(META_PREFIX)) return {text:raw,total:null,base:null};
    const end=raw.indexOf(']]');
    if(end<0) return {text:raw,total:null,base:null};
    try{
      const meta=JSON.parse(raw.slice(META_PREFIX.length,end));
      return {text:raw.slice(end+2).replace(/^\n/,''),total:Number(meta.total),base:Number(meta.base)};
    }catch(_){ return {text:raw,total:null,base:null}; }
  }
  function buildSaleNote(text,base,total){
    const clean=String(text||'').trim(), b=round2(base), t=round2(total);
    if(Math.abs(b-t)<0.005) return clean;
    return `${META_PREFIX}${JSON.stringify({base:b,total:t})}]]${clean?'\n'+clean:''}`;
  }
  function saleTotal(s){ const meta=parseSaleNote(s.note); return Number.isFinite(meta.total)?round2(meta.total):rawSaleTotal(s); }
  function saleDisplayNote(s){ return parseSaleNote(s.note).text.trim(); }
  function saleDiscount(s){ return Math.max(0,round2(rawSaleTotal(s)-saleTotal(s))); }
  function parseMoney(v){ const n=Number(String(v??'').replace(/\s/g,'').replace(',','.')); return Number.isFinite(n)?round2(n):null; }
  function monthSales(){ return state.sales.filter(s=>sameMonth(s.sale_date)); }
  function monthPrestationStats(){
    const counts=new Map();
    monthSales().forEach(s=>{
      (s.sale_lines||[]).forEach(l=>{
        if(l.type_snapshot!=='prestation') return;
        const name=String(l.name_snapshot||'Prestation').trim()||'Prestation';
        counts.set(name,(counts.get(name)||0)+(Number(l.quantity)||0));
      });
    });
    const ordered=[];
    state.catalog.filter(x=>x.type==='prestation').sort((a,b)=>Number(a.sort_order)-Number(b.sort_order)).forEach(item=>{
      const name=String(item.name||'').trim();
      if(!name || ordered.some(x=>x.name===name)) return;
      ordered.push({name,count:counts.get(name)||0});
      counts.delete(name);
    });
    [...counts.entries()].sort((a,b)=>a[0].localeCompare(b[0],'fr',{sensitivity:'base'})).forEach(([name,count])=>ordered.push({name,count}));
    return ordered;
  }
  function clientCode(c){ return c ? `CL${String(Number(c.client_number)||0).padStart(4,'0')}` : ''; }
  function clientName(c){ return c ? `${String(c.first_name||'').trim()} ${String(c.last_name||'').trim()}`.trim() : ''; }
  function clientForSale(s){ return state.clients.find(c=>c.id===s.client_id) || null; }
  function clientAppointmentCount(clientId){
    if(!clientId) return 0;
    return state.sales.filter(s=>s.client_id===clientId && (s.sale_lines||[]).some(l=>l.type_snapshot==='prestation')).length;
  }
  function loyaltyInfo(clientId){
    const completed=clientAppointmentCount(clientId);
    const hasPrestation=state.cart.some(l=>l.item.type==='prestation');
    const currentAppointment=completed+(hasPrestation?1:0);
    const eligible=completed>=5 || (hasPrestation && currentAppointment>=5);
    return {completed,hasPrestation,currentAppointment,eligible};
  }
  function loyaltyPercent(){ return Math.min(100,Math.max(0,Number(state.loyaltyDiscountPercent)||0)); }
  function percentLabel(v){ return new Intl.NumberFormat('fr-BE',{maximumFractionDigits:2}).format(Number(v)||0); }
  function clientSaleLabel(s){
    const c=clientForSale(s);
    if(c) return `${clientCode(c)} - ${clientName(c)}`;
    const legacy=saleDisplayNote(s);
    return legacy || 'Ancienne vente (sans client)';
  }
  function saleBreakdown(s){
    let rawPrest=0, rawProd=0;
    (s.sale_lines||[]).forEach(l=>{
      const v=Number(l.unit_price)*Number(l.quantity);
      if(l.type_snapshot==='prestation') rawPrest+=v; else rawProd+=v;
    });
    const raw=round2(rawPrest+rawProd), paid=saleTotal(s), ratio=raw>0?paid/raw:0;
    return {raw,paid,discount:Math.max(0,round2(raw-paid)),prest:round2(rawPrest*ratio),prod:round2(rawProd*ratio),ratio};
  }
  function exportMonthExcel(){
    if(!window.XLSX){ notify('Le module Excel n’a pas pu être chargé. Vérifie la connexion Internet puis recharge la page.','error'); return; }
    const sales=monthSales().slice().sort((a,b)=>new Date(a.sale_date)-new Date(b.sale_date));
    let ca=0,prest=0,prod=0,discounts=0;
    const payTotals=Object.fromEntries(PAYMENTS.map(p=>[p.id,0]));
    sales.forEach(s=>{
      const b=saleBreakdown(s); ca+=b.paid; prest+=b.prest; prod+=b.prod; discounts+=b.discount;
      payTotals[s.payment_method]=(payTotals[s.payment_method]||0)+b.paid;
    });
    ca=round2(ca); prest=round2(prest); prod=round2(prod); discounts=round2(discounts);
    const ym=`${state.month.getFullYear()}-${String(state.month.getMonth()+1).padStart(2,'0')}`;
    const niceMonth=new Intl.DateTimeFormat('fr-BE',{month:'long',year:'numeric'}).format(state.month);

    const summary=[
      ['CHIFFRE D’AFFAIRES MENSUEL'],['Mois',niceMonth],[],['Indicateur','Montant / valeur'],
      ['Chiffre d’affaires',ca],['Prestations',prest],['Produits',prod],['Remises accordées',discounts],
      ['Nombre de ventes',sales.length],['Panier moyen',sales.length?round2(ca/sales.length):0],[],
      ['Moyen de paiement','Montant','Part du CA'],
      ...PAYMENTS.map(p=>[p.label,round2(payTotals[p.id]||0),ca?round2((payTotals[p.id]||0)/ca*100)/100:0])
    ];
    const wsSummary=XLSX.utils.aoa_to_sheet(summary);
    wsSummary['!cols']=[{wch:28},{wch:20},{wch:14}];
    wsSummary['!merges']=[XLSX.utils.decode_range('A1:C1')];
    ['B5','B6','B7','B8','B10','B13','B14','B15'].forEach(a=>{if(wsSummary[a]) wsSummary[a].z='#,##0.00 [$€-fr-BE]';});
    ['C13','C14','C15'].forEach(a=>{if(wsSummary[a]) wsSummary[a].z='0.0%';});

    const saleRows=[['Date','Heure','N° client','Client','E-mail','Téléphone','Remarque','Mode de paiement','Sous-total (€)','Remise (€)','Total payé (€)','Prestations encaissées (€)','Produits encaissés (€)','Nombre de lignes']];
    sales.forEach(s=>{
      const d=new Date(s.sale_date), b=saleBreakdown(s), c=clientForSale(s);
      saleRows.push([
        new Date(d.getFullYear(),d.getMonth(),d.getDate()),`${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`,
        c?clientCode(c):'',c?clientName(c):'',c?.email||'',c?.phone||'',saleDisplayNote(s),payInfo(s.payment_method).label,
        b.raw,b.discount,b.paid,b.prest,b.prod,(s.sale_lines||[]).length
      ]);
    });
    const wsSales=XLSX.utils.aoa_to_sheet(saleRows);
    wsSales['!cols']=[{wch:12},{wch:8},{wch:11},{wch:28},{wch:30},{wch:18},{wch:30},{wch:18},{wch:16},{wch:14},{wch:16},{wch:24},{wch:21},{wch:16}];
    wsSales['!autofilter']={ref:`A1:N${Math.max(1,saleRows.length)}`};
    for(let r=2;r<=saleRows.length;r++){
      if(wsSales[`A${r}`]) wsSales[`A${r}`].z='dd/mm/yyyy';
      ['I','J','K','L','M'].forEach(c=>{if(wsSales[`${c}${r}`]) wsSales[`${c}${r}`].z='#,##0.00 [$€-fr-BE]';});
    }

    const detailRows=[['Date','Heure','N° client','Client','Type','Désignation','Note prestation','Quantité','Prix unitaire (€)','Montant brut (€)','Remise répartie (€)','Montant encaissé (€)','Mode de paiement','Remarque vente']];
    sales.forEach(s=>{
      const d=new Date(s.sale_date), b=saleBreakdown(s), note=saleDisplayNote(s), pay=payInfo(s.payment_method).label, c=clientForSale(s);
      (s.sale_lines||[]).forEach(l=>{
        const gross=round2(Number(l.unit_price)*Number(l.quantity)), net=round2(gross*b.ratio), lineDiscount=Math.max(0,round2(gross-net));
        detailRows.push([new Date(d.getFullYear(),d.getMonth(),d.getDate()),`${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`,c?clientCode(c):'',c?clientName(c):'',l.type_snapshot==='produit'?'Produit':'Prestation',l.name_snapshot,l.type_snapshot==='prestation'?(l.prestation_note||''):'',Number(l.quantity),Number(l.unit_price),gross,lineDiscount,net,pay,note]);
      });
    });
    const wsDetail=XLSX.utils.aoa_to_sheet(detailRows);
    wsDetail['!cols']=[{wch:12},{wch:8},{wch:11},{wch:28},{wch:13},{wch:38},{wch:36},{wch:10},{wch:17},{wch:17},{wch:19},{wch:20},{wch:18},{wch:30}];
    wsDetail['!autofilter']={ref:`A1:N${Math.max(1,detailRows.length)}`};
    for(let r=2;r<=detailRows.length;r++){
      if(wsDetail[`A${r}`]) wsDetail[`A${r}`].z='dd/mm/yyyy';
      ['I','J','K','L'].forEach(c=>{if(wsDetail[`${c}${r}`]) wsDetail[`${c}${r}`].z='#,##0.00 [$€-fr-BE]';});
    }

    const wb=XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb,wsSummary,'Résumé');
    XLSX.utils.book_append_sheet(wb,wsSales,'Ventes');
    XLSX.utils.book_append_sheet(wb,wsDetail,'Détail');
    XLSX.writeFile(wb,`CA_${ym}.xlsx`,{compression:true});
    notify(`Export Excel ${niceMonth} créé.`);
  }
  function notify(msg,type='success'){ const old=document.querySelector('.toast'); if(old) old.remove(); const e=document.createElement('div'); e.className=`toast alert ${type}`; e.textContent=msg; Object.assign(e.style,{position:'fixed',right:'16px',bottom:'16px',zIndex:'500',maxWidth:'360px',boxShadow:'0 12px 40px rgba(0,0,0,.4)'}); document.body.appendChild(e); setTimeout(()=>e.remove(),3200); }

  async function init(){
    if(state.pinCode){
      try{
        await loadAll(false);
        state.pinUnlocked=true;
      }catch(_){
        state.pinCode='';
        state.pinUnlocked=false;
        sessionStorage.removeItem('lashglam_pin_code');
      }
    }
    render();
    if('serviceWorker' in navigator){
      let reloading=false;
      navigator.serviceWorker.addEventListener('controllerchange',()=>{ if(reloading)return; reloading=true; location.reload(); });
      navigator.serviceWorker.register('./service-worker.js',{updateViaCache:'none'}).then(reg=>{
        reg.update().catch(()=>{});
        if(reg.waiting) reg.waiting.postMessage({type:'SKIP_WAITING'});
        reg.addEventListener('updatefound',()=>{
          const worker=reg.installing;
          if(!worker)return;
          worker.addEventListener('statechange',()=>{
            if(worker.state==='installed' && navigator.serviceWorker.controller){ worker.postMessage({type:'SKIP_WAITING'}); }
          });
        });
      }).catch(()=>{});
    }
  }

  async function loadAll(seedIfEmpty=true){
    const {data,error}=await sb.rpc('app_load_all',{p_pin:state.pinCode});
    if(error) throw error;
    state.ownerId=data?.owner_id||null;
    state.catalog=Array.isArray(data?.catalog)?data.catalog:[];
    state.clients=Array.isArray(data?.clients)?data.clients:[];
    state.sales=Array.isArray(data?.sales)?data.sales:[];
    state.loyaltyDiscountPercent=Number(data?.settings?.loyalty_discount_percent ?? 10);
    state.clientError=null;
    state.settingsError=null;
    if(seedIfEmpty && state.catalog.length===0){
      const seed=await sb.rpc('app_seed_defaults',{p_pin:state.pinCode,p_items:DEFAULT_CATALOG});
      if(seed.error) throw seed.error;
      return loadAll(false);
    }
  }

  function render(){
    if(!state.pinUnlocked){ renderPinLock(); return; }
    app.innerHTML = shellHTML();
    bindShell();
    renderView();
  }

  function renderPinLock(){
    app.innerHTML=`<div class="center-screen"><form id="pinForm" class="auth-card pin-card">
      <img class="brand-logo pin-logo" src="./logo-lashglam.png" alt="LASHGLAM">
      <p class="eyebrow">LASHGLAM</p><h1>Code d’accès</h1>
      <p class="muted">Entre le code à 4 chiffres pour ouvrir l’application.</p>
      <label>Code<input id="pinCode" class="pin-input" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" autofocus placeholder="••••"></label>
      <div id="pinMsg"></div>
      <button class="primary full" type="submit">Ouvrir l’application</button>
      <small class="muted">Version ${VERSION}</small>
    </form></div>`;
    const form=document.getElementById('pinForm'), input=document.getElementById('pinCode'), msg=document.getElementById('pinMsg');
    input.focus();
    input.addEventListener('input',()=>{ input.value=input.value.replace(/\D/g,'').slice(0,4); msg.innerHTML=''; });
    form.onsubmit=async e=>{
      e.preventDefault();
      const pin=input.value.trim();
      if(pin.length!==4){ msg.innerHTML='<div class="alert error">Entre un code à 4 chiffres.</div>'; return; }
      const submit=form.querySelector('button[type="submit"]');
      submit.disabled=true; submit.textContent='Vérification…';
      state.pinCode=pin;
      try{
        await loadAll();
        state.pinUnlocked=true;
        sessionStorage.setItem('lashglam_pin_code',pin);
        render();
      }catch(err){
        state.pinCode=''; state.pinUnlocked=false;
        sessionStorage.removeItem('lashglam_pin_code');
        input.value=''; input.focus();
        const migrationMissing=/app_load_all|function .* does not exist|schema cache/i.test(String(err?.message||''));
        msg.innerHTML=`<div class="alert error">${migrationMissing?'La mise à jour Supabase v1.16 doit être exécutée une fois.':'Code incorrect.'}</div>`;
        submit.disabled=false; submit.textContent='Ouvrir l’application';
      }
    };
  }

  function shellHTML(){
    return `<div class="shell"><header class="topbar"><img class="brand-logo" src="./logo-lashglam.png" alt="LASHGLAM"><div class="topbar-title"><strong>LASHGLAM</strong><small class="brand-subtitle">Lash Lift Studio</small></div>
      <nav class="nav">${[['sale','Nouvelle vente'],['dashboard','Tableau de bord'],['catalog','Catalogue'],['clients','Clients'],['history','Historique']].map(([id,l])=>`<button data-view="${id}" class="${state.view===id?'active':''}">${l}</button>`).join('')}</nav>
      <div class="top-actions"><span class="connection-dot">Supabase · PIN</span><button id="lockApp" class="secondary">Verrouiller</button></div></header>
      <main id="view" class="page"></main><div class="footer">PWA directe GitHub Pages · v${VERSION}</div></div>`;
  }
  function bindShell(){
    document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{state.view=b.dataset.view;render();});
    document.getElementById('lockApp').onclick=()=>{
      state.pinUnlocked=false;
      state.pinCode='';
      sessionStorage.removeItem('lashglam_pin_code');
      render();
    };
  }
  function renderView(){ if(state.view==='dashboard') renderDashboard(); else if(state.view==='sale') renderSale(); else if(state.view==='history') renderHistory(); else if(state.view==='clients') renderClients(); else renderCatalogAdmin(); }
  function monthNavHTML(){ return `<div class="month-nav"><button id="prevMonth" class="secondary">‹</button><div class="month-label">${esc(monthLabel())}</div><button id="nextMonth" class="secondary">›</button></div>`; }
  function bindMonthNav(){ document.getElementById('prevMonth').onclick=()=>{state.month=new Date(state.month.getFullYear(),state.month.getMonth()-1,1);renderView();}; document.getElementById('nextMonth').onclick=()=>{state.month=new Date(state.month.getFullYear(),state.month.getMonth()+1,1);renderView();}; }

  function renderDashboard(){
    const sales=monthSales(); let ca=0,prest=0,prod=0;
    sales.forEach(s=>{ const b=saleBreakdown(s); ca+=b.paid; prest+=b.prest; prod+=b.prod; });
    ca=round2(ca); prest=round2(prest); prod=round2(prod);
    const payTotals=Object.fromEntries(PAYMENTS.map(p=>[p.id,0])); sales.forEach(s=>payTotals[s.payment_method]=(payTotals[s.payment_method]||0)+saleTotal(s));
    document.getElementById('view').innerHTML=`<div class="page-head"><div><h1>Tableau de bord</h1><p>Analyse mensuelle de ton activité.</p></div><div class="dashboard-tools">${monthNavHTML()}<button id="exportExcel" class="primary export-btn" type="button">↓ Exporter Excel</button></div></div>
      <div class="metric-grid"><div class="metric"><span>Chiffre d’affaires</span><strong>${euro(ca)}</strong></div><div class="metric"><span>Prestations</span><strong>${euro(prest)}</strong></div><div class="metric"><span>Produits</span><strong>${euro(prod)}</strong></div><div class="metric"><span>Ventes</span><strong>${sales.length}</strong></div><div class="metric"><span>Panier moyen</span><strong>${euro(sales.length?ca/sales.length:0)}</strong></div></div>
      <section class="panel"><h2>Moyens de paiement</h2><div class="payment-bars">${PAYMENTS.map(p=>{const v=payTotals[p.id]||0,pct=ca?Math.round(v/ca*100):0;return `<div class="payment-row"><strong>${p.icon} ${p.label}</strong><div class="bar"><i style="width:${pct}%"></i></div><span>${euro(v)} · ${pct}%</span></div>`}).join('')}</div></section>`;
    bindMonthNav();
    document.getElementById('exportExcel').onclick=exportMonthExcel;
  }

  function renderSale(){
    const items=state.catalog.filter(x=>x.type===state.catalogTab).sort((a,b)=>a.sort_order-b.sort_order);
    const selectedClient=state.clients.find(c=>c.id===state.selectedClientId)||null;
    const loyalty=selectedClient?loyaltyInfo(selectedClient.id):{completed:0,hasPrestation:false,currentAppointment:0,eligible:false};
    const baseTotal=round2(state.cart.reduce((a,l)=>a+Number(l.item.price)*l.qty,0));
    const loyaltyPct=loyaltyPercent(), loyaltyPctText=percentLabel(loyaltyPct);
    const loyaltyTotal=loyalty.eligible?round2(baseTotal*(1-loyaltyPct/100)):baseTotal;
    const entered=state.manualTotal===null?loyaltyTotal:Math.min(loyaltyTotal,Math.max(0,round2(state.manualTotal)));
    const discount=Math.max(0,round2(baseTotal-entered));
    const discountPct=baseTotal?Math.round(discount/baseTotal*100):0;
    const canChoosePayment=!!selectedClient;
    const canSave=state.cart.length>0 && !!selectedClient && !!state.payment;
    const loyaltyText=selectedClient ? (loyalty.completed>=5
      ? `<div class="loyalty-banner active">★ Fidélité active : ${loyaltyPctText} % de remise automatique · ${loyalty.completed} RDV réalisés</div>`
      : loyalty.eligible
        ? `<div class="loyalty-banner active">★ ${loyalty.currentAppointment}e RDV : ${loyaltyPctText} % de remise appliquée automatiquement</div>`
        : `<div class="loyalty-banner">${loyalty.completed} RDV réalisé${loyalty.completed>1?'s':''} · ${5-loyalty.completed} avant la remise fidélité de ${loyaltyPctText} %</div>`)
      : '';
    const discountText=discount>0
      ? `${loyalty.eligible?'Remise fidélité incluse · ':''}Remise totale : −${euro(discount)} (${discountPct} %)`
      : 'Aucune remise';

    document.getElementById('view').innerHTML=`<div class="page-head"><div><h1>Nouvelle vente</h1><p>Sélectionne d’abord le client, puis les prestations et le moyen de paiement.</p></div></div>${state.saleSuccess?`<div class="alert success sale-success">✓ ${esc(state.saleSuccess)}</div>`:''}${state.clientError?`<div class="alert error">Le fichier clients n’est pas encore configuré dans Supabase. Exécute le fichier <strong>supabase/update_v1.8_clients.sql</strong>.</div>`:''}
      <div class="checkout"><section><div class="catalog-tabs"><button id="tabPrest" class="${state.catalogTab==='prestation'?'primary':'secondary'}">Prestations</button><button id="tabProd" class="${state.catalogTab==='produit'?'primary':'secondary'}">Produits</button></div>
      <div class="catalog-grid">${items.length?items.map(item=>catalogCard(item)).join(''):'<div class="empty">Aucun élément dans cette catégorie.</div>'}</div></section>
      <aside class="cart"><h2>Panier</h2>
      <div class="checkout-step client-step"><div class="step-title"><span>1</span><strong>Client</strong></div><label class="client-search-label" for="clientSearchSale">Rechercher un client</label><div class="client-select-row client-search-sale-row"><div class="client-search-sale"><input id="clientSearchSale" type="search" autocomplete="off" spellcheck="false" placeholder="Tape le nom du client (ex. Flora)…" ${state.clientError?'disabled':''}><div id="clientSearchResults" class="client-search-results"></div></div><button id="newClientFromSale" class="secondary" type="button" ${state.clientError?'disabled':''}>+ Nouveau</button></div><div class="client-search-help">Tu peux rechercher par prénom, nom ou n° client. Clique sur le résultat pour le sélectionner.</div>${selectedClient?`<div class="selected-client"><div><small>Client sélectionné</small><strong>${esc(clientCode(selectedClient)+' - '+clientName(selectedClient))}</strong><span>${esc(selectedClient.email||'Pas d’e-mail')}${selectedClient.phone?' · '+esc(selectedClient.phone):''}</span></div><button id="clearSelectedClient" class="text-btn client-change-btn" type="button">Changer</button></div>${loyaltyText}`:'<div class="locked-hint">Commence à taper le nom du client ci-dessus, puis sélectionne-le dans la liste.</div>'}</div>
      <div class="cart-lines">${state.cart.length?state.cart.map((l,i)=>`<div class="cart-line"><div class="cart-line-head"><strong>${esc(l.item.name)}</strong><b>${euro(l.item.price*l.qty)}</b></div><div class="qty"><button data-minus="${i}">−</button><strong>${l.qty}</strong><button data-plus="${i}">+</button><span>${euro(l.item.price)} / unité</span></div>${l.item.type==='prestation'?`<label class="cart-prestation-note">Note prestation <small>Facultatif · longueur, couleur, courbure, style…</small><textarea data-cart-note="${i}" placeholder="Ex. 10–12 mm, brun, courbure C, effet naturel…">${esc(l.note||'')}</textarea></label>`:''}</div>`).join(''):'<div class="empty">Le panier est vide.</div>'}</div>
      <div class="cart-subtotal"><span>Sous-total</span><strong>${euro(baseTotal)}</strong></div>
      <div class="manual-total-block"><label for="manualTotal">Total à payer <small>${loyalty.eligible?`La remise fidélité de ${loyaltyPctText} % est automatique. Tu peux encore diminuer le total.`:'Modifiable pour appliquer une remise.'}</small></label><div class="manual-total-input"><input id="manualTotal" inputmode="decimal" autocomplete="off" value="${entered.toFixed(2).replace('.',',')}" ${state.cart.length?'':'disabled'}><span>€</span></div><div id="discountInfo" class="discount-info ${discount>0?'active':''}">${discountText}</div>${discount>0?`<button id="resetDiscount" class="text-btn reset-discount" type="button">${loyalty.eligible?'Revenir à la remise fidélité':'Annuler la remise'}</button>`:''}</div>
      <label style="margin-top:12px">Date<input id="saleDate" type="date" value="${state.saleDate}"></label>
      <div class="checkout-step payment-step ${canChoosePayment?'':'locked'}"><div class="step-title"><span>2</span><strong>Mode de paiement</strong></div>${canChoosePayment?'':'<div class="locked-hint">Sélectionne d’abord le client.</div>'}<div class="pay-grid">${PAYMENTS.map(p=>`<button class="pay-btn ${state.payment===p.id?'active':''}" data-pay="${p.id}" ${canChoosePayment?'':'disabled'}>${p.icon} ${p.label}</button>`).join('')}</div></div>
      <label>Remarque<textarea id="saleNote" placeholder="Facultatif">${esc(state.note)}</textarea></label><button id="saveSale" class="primary full" style="margin-top:12px" ${canSave?'':'disabled'}>Enregistrer la vente</button></aside></div>`;

    document.getElementById('tabPrest').onclick=()=>{state.catalogTab='prestation';renderSale();};
    document.getElementById('tabProd').onclick=()=>{state.catalogTab='produit';renderSale();};
    document.querySelectorAll('[data-add]').forEach(x=>x.onclick=()=>addCart(x.dataset.add));
    document.querySelectorAll('[data-minus]').forEach(x=>x.onclick=()=>changeQty(+x.dataset.minus,-1));
    document.querySelectorAll('[data-plus]').forEach(x=>x.onclick=()=>changeQty(+x.dataset.plus,1));
    document.querySelectorAll('[data-cart-note]').forEach(x=>x.oninput=()=>{ const i=Number(x.dataset.cartNote); if(state.cart[i]) state.cart[i].note=x.value; });
    document.querySelectorAll('[data-pay]').forEach(x=>x.onclick=()=>{ if(!selectedClient)return; state.payment=x.dataset.pay;renderSale(); });
    const clientSearchInput=document.getElementById('clientSearchSale');
    const clientSearchResults=document.getElementById('clientSearchResults');
    const normalizeText=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    let currentClientMatches=[];
    const selectClientFromSearch=id=>{
      const client=state.clients.find(c=>c.id===id);
      if(!client)return;
      state.selectedClientId=id;
      state.payment=null;
      state.manualTotal=null;
      state.saleSuccess='';
      renderSale();
    };
    const renderClientSearchResults=(query='',showAll=false)=>{
      if(!clientSearchResults)return;
      const q=normalizeText(query.trim());
      let matches=state.clients.slice().sort((a,b)=>clientName(a).localeCompare(clientName(b),'fr',{sensitivity:'base'}));
      if(q){
        const tokens=q.split(/\s+/).filter(Boolean);
        matches=matches.filter(c=>{
          const haystack=normalizeText([clientCode(c),c.first_name,c.last_name,clientName(c),c.email,c.phone].join(' '));
          return tokens.every(t=>haystack.includes(t));
        });
        matches.sort((a,b)=>{
          const an=normalizeText(clientName(a)), bn=normalizeText(clientName(b));
          const as=an.startsWith(q)?0:1, bs=bn.startsWith(q)?0:1;
          return as-bs || an.localeCompare(bn,'fr');
        });
      } else if(!showAll){
        currentClientMatches=[];
        clientSearchResults.classList.remove('open');
        clientSearchResults.innerHTML='';
        return;
      }
      currentClientMatches=matches.slice(0,12);
      clientSearchResults.innerHTML=currentClientMatches.length?currentClientMatches.map(c=>`<button type="button" class="client-search-result" data-client-result="${c.id}"><strong>${esc(clientName(c))}</strong><span>${esc(clientCode(c))}${c.phone?' · '+esc(c.phone):''}${c.email?' · '+esc(c.email):''}</span></button>`).join(''):`<div class="client-search-empty">Aucun client trouvé. Utilise « + Nouveau » pour le créer.</div>`;
      clientSearchResults.classList.add('open');
      clientSearchResults.querySelectorAll('[data-client-result]').forEach(btn=>btn.onclick=()=>selectClientFromSearch(btn.dataset.clientResult));
    };
    if(clientSearchInput){
      clientSearchInput.oninput=e=>renderClientSearchResults(e.target.value,true);
      clientSearchInput.onfocus=e=>renderClientSearchResults(e.target.value,true);
      clientSearchInput.onkeydown=e=>{
        if(e.key==='Escape'){
          clientSearchResults.classList.remove('open');
          clientSearchInput.blur();
        } else if(e.key==='Enter'){
          e.preventDefault();
          if(currentClientMatches.length) selectClientFromSearch(currentClientMatches[0].id);
        }
      };
    }
    document.addEventListener('click',function closeClientSearch(ev){
      if(!clientSearchResults || !clientSearchResults.classList.contains('open'))return;
      if(ev.target.closest('.client-search-sale'))return;
      clientSearchResults.classList.remove('open');
      document.removeEventListener('click',closeClientSearch);
    });
    const clearSelectedClient=document.getElementById('clearSelectedClient');
    if(clearSelectedClient) clearSelectedClient.onclick=()=>{ state.selectedClientId=null; state.payment=null; state.manualTotal=null; state.saleSuccess=''; renderSale(); };
    document.getElementById('newClientFromSale').onclick=()=>openClientModal(null,{selectAfter:true});
    const totalInput=document.getElementById('manualTotal');
    totalInput.oninput=e=>{
      const value=parseMoney(e.target.value); if(value===null)return;
      state.manualTotal=Math.min(loyaltyTotal,Math.max(0,value));
      const d=Math.max(0,round2(baseTotal-state.manualTotal)), pct=baseTotal?Math.round(d/baseTotal*100):0;
      const info=document.getElementById('discountInfo'); if(info){ info.classList.toggle('active',d>0); info.textContent=d>0?`${loyalty.eligible?'Remise fidélité incluse · ':''}Remise totale : −${euro(d)} (${pct} %)`:'Aucune remise'; }
    };
    totalInput.onblur=e=>{ const value=parseMoney(e.target.value); state.manualTotal=value===null?null:Math.min(loyaltyTotal,Math.max(0,value)); renderSale(); };
    const reset=document.getElementById('resetDiscount'); if(reset) reset.onclick=()=>{state.manualTotal=null;renderSale();};
    document.getElementById('saleDate').onchange=e=>state.saleDate=e.target.value;
    document.getElementById('saleNote').oninput=e=>state.note=e.target.value;
    document.getElementById('saveSale').onclick=saveSale;
  }
  function catalogCard(item){ const img=item.image_url?`<img src="${esc(item.image_url)}" alt="" onerror="this.outerHTML='<div class=&quot;img-fallback&quot;>Image</div>'">`:'<div class="img-fallback">Image</div>'; return `<article class="catalog-card ${item.is_solo?'solo':''}" data-add="${item.id}">${img}<div class="card-body"><strong>${esc(item.name)}</strong><small>${item.type==='prestation'&&item.duration_minutes?durationLabel(item.duration_minutes):item.type==='produit'?'Produit':''}</small><b>${euro(item.price)}</b><div class="add-hint">+ Ajouter</div></div></article>`; }
  function durationLabel(m){ const h=Math.floor(m/60),min=m%60; return h&&min?`${h}h${String(min).padStart(2,'0')}`:h?`${h}h`:`${min} min`; }
  function addCart(id){ state.saleSuccess=''; state.manualTotal=null; const item=state.catalog.find(x=>x.id===id); if(!item)return; const l=state.cart.find(x=>x.item.id===id); if(l)l.qty++; else state.cart.push({item,qty:1,note:''}); renderSale(); }
  function changeQty(i,d){ state.manualTotal=null; state.cart[i].qty+=d; if(state.cart[i].qty<=0)state.cart.splice(i,1); renderSale(); }
  async function saveSale(){
    if(!state.cart.length) return;
    const client=state.clients.find(c=>c.id===state.selectedClientId);
    if(!client){ notify('Sélectionne ou crée le client avant de valider la vente.','error'); return; }
    if(!state.payment){ notify('Sélectionne le moyen de paiement.','error'); return; }
    const baseTotal=round2(state.cart.reduce((a,l)=>a+Number(l.item.price)*l.qty,0));
    const loyalty=loyaltyInfo(client.id), loyaltyPct=loyaltyPercent(), loyaltyPctText=percentLabel(loyaltyPct), loyaltyTotal=loyalty.eligible?round2(baseTotal*(1-loyaltyPct/100)):baseTotal;
    const finalTotal=state.manualTotal===null?loyaltyTotal:Math.min(loyaltyTotal,Math.max(0,round2(state.manualTotal)));
    const btn=document.getElementById('saveSale'); btn.disabled=true; btn.textContent='Enregistrement…';
    const dt=new Date(`${state.saleDate}T12:00:00`);
    const storedNote=buildSaleNote(state.note,baseTotal,finalTotal);
    const lines=state.cart.map(l=>({catalog_item_id:l.item.id,name_snapshot:l.item.name,type_snapshot:l.item.type,unit_price:l.item.price,quantity:l.qty,prestation_note:l.item.type==='prestation'?String(l.note||'').trim():''}));
    const {error}=await sb.rpc('app_save_sale',{p_pin:state.pinCode,p_client_id:client.id,p_sale_date:dt.toISOString(),p_payment_method:state.payment,p_note:storedNote,p_lines:lines});
    if(error){notify(error.message,'error');renderSale();return;}
    const loyaltyApplied=loyalty.eligible;
    state.cart=[]; state.note=''; state.manualTotal=null; state.saleDate=toDateInput(new Date()); state.selectedClientId=null; state.payment=null;
    state.saleSuccess=`Vente validée pour ${clientCode(client)} - ${clientName(client)}${loyaltyApplied?` · remise fidélité ${loyaltyPctText} %`:''}`;
    await loadAll(); state.view='sale'; render();
    notify(loyaltyApplied?`Vente validée · remise fidélité ${loyaltyPctText} % appliquée.`:finalTotal<baseTotal?`Vente validée avec une remise de ${euro(baseTotal-finalTotal)}.`:'Vente validée.');
  }

  function renderHistory(){
    const sales=monthSales(), total=sales.reduce((a,s)=>a+saleTotal(s),0);
    const prestationStats=monthPrestationStats();
    const prestationTotal=prestationStats.reduce((a,x)=>a+Number(x.count||0),0);
    document.getElementById('view').innerHTML=`<div class="page-head"><div><h1>Historique</h1><p>Ventes regroupées par mode de paiement et nombre de prestations réalisées par type.</p></div>${monthNavHTML()}</div><div class="history-total">${sales.length} vente${sales.length>1?'s':''} · ${euro(total)}</div>
      <section class="history-prestation-panel"><div class="history-prestation-head"><div><span>STATISTIQUES · ${esc(monthLabel())}</span><h2>Nombre de prestations par type</h2><p>Comptage automatique de toutes les prestations enregistrées pendant le mois sélectionné.</p></div><div class="history-prestation-total"><strong>${prestationTotal}</strong><span>prestation${prestationTotal!==1?'s':''} au total</span></div></div>
      <div class="history-prestation-grid">${prestationStats.length?prestationStats.map(x=>`<div class="history-prestation-row ${x.count?'has-count':'zero-count'}"><span>${esc(x.name)}</span><strong>${x.count}</strong></div>`).join(''):'<div class="empty">Aucune prestation dans le catalogue.</div>'}</div></section>
      <div class="history-groups">${PAYMENTS.map(p=>historyGroup(p,sales.filter(s=>s.payment_method===p.id))).join('')}</div>`;
    bindMonthNav();
    document.querySelectorAll('[data-delete-sale]').forEach(b=>b.onclick=()=>deleteHistorySale(b.dataset.deleteSale));
    document.querySelectorAll('[data-delete-line]').forEach(b=>b.onclick=()=>deleteHistoryLine(b.dataset.deleteLine,b.dataset.saleId));
  }
  function historyGroup(p,sales){
    const total=sales.reduce((a,s)=>a+saleTotal(s),0);
    return `<details class="pay-group" open><summary><div class="pay-icon">${p.icon}</div><div class="pay-title"><strong>${p.label}</strong><span>${sales.length} vente${sales.length>1?'s':''}</span></div><b>${euro(total)}</b></summary><div class="pay-body">${sales.length?sales.map(s=>{
      const raw=rawSaleTotal(s), paid=saleTotal(s), discount=saleDiscount(s), note=saleDisplayNote(s), c=clientForSale(s);
      const title=c?`${clientCode(c)} - ${clientName(c)}`:(note||'Ancienne vente (sans client)');
      return `<details class="sale-card"><summary><div><strong>${esc(title)}</strong><span>${saleHistoryDateTime(s)}</span></div><b>${euro(paid)}</b></summary><div class="sale-details">${c?`<div class="history-client"><strong>${esc(clientCode(c)+' - '+clientName(c))}</strong><span>${esc(c.email||'')}${c.phone?' · '+esc(c.phone):''}</span></div>`:''}${note&&c?`<div class="history-note">Remarque : ${esc(note)}</div>`:''}${(s.sale_lines||[]).map(l=>`<div class="sale-line"><div class="sale-line-main"><strong>${esc(l.name_snapshot)}</strong><br><small>${l.quantity} × ${euro(l.unit_price)} · ${l.type_snapshot==='produit'?'Produit':'Prestation'}</small>${l.type_snapshot==='prestation'&&l.prestation_note?`<div class="history-prestation-note">📝 ${esc(l.prestation_note)}</div>`:''}</div><div class="sale-line-actions"><b>${euro(Number(l.unit_price)*Number(l.quantity))}</b><button class="history-delete-line" type="button" data-delete-line="${l.id}" data-sale-id="${s.id}" title="Supprimer cette ligne">×</button></div></div>`).join('')}${discount>0?`<div class="history-discount"><div><span>Sous-total</span><b>${euro(raw)}</b></div><div><span>Remise appliquée</span><b>−${euro(discount)}</b></div><div class="history-paid"><span>Total payé</span><b>${euro(paid)}</b></div></div>`:''}<div class="sale-footer"><button class="danger-btn compact" type="button" data-delete-sale="${s.id}">Supprimer la vente complète</button></div></div></details>`;
    }).join(''):'<div class="empty">Aucune vente.</div>'}</div></details>`;
  }
  async function deleteHistorySale(id){
    const sale=state.sales.find(s=>s.id===id);
    if(!sale) return;
    const amount=euro(saleTotal(sale));
    if(!confirm(`Supprimer définitivement cette vente de ${amount} ?\n\nCette action supprimera aussi toutes les prestations et tous les produits de cette vente.`)) return;
    const {error}=await sb.rpc('app_delete_sale',{p_pin:state.pinCode,p_sale_id:id});
    if(error){ notify('Suppression : '+error.message,'error'); return; }
    await loadAll(); renderHistory(); notify('Vente supprimée.');
  }
  async function deleteHistoryLine(lineId,saleId){
    const sale=state.sales.find(s=>s.id===saleId);
    const line=sale?.sale_lines?.find(l=>l.id===lineId);
    if(!sale||!line) return;
    const lines=sale.sale_lines||[];
    if(lines.length===1){
      if(!confirm(`« ${line.name_snapshot} » est le seul élément de cette vente.\n\nSupprimer la vente complète ?`)) return;
      const {error}=await sb.rpc('app_delete_sale',{p_pin:state.pinCode,p_sale_id:saleId});
      if(error){ notify('Suppression : '+error.message,'error'); return; }
      await loadAll(); renderHistory(); notify('Vente supprimée.'); return;
    }
    if(!confirm(`Supprimer « ${line.name_snapshot} » de cette vente ?`)) return;
    const oldBase=rawSaleTotal(sale), oldDiscount=saleDiscount(sale), removed=round2(Number(line.unit_price)*Number(line.quantity));
    const newBase=Math.max(0,round2(oldBase-removed)), newTotal=Math.max(0,round2(newBase-oldDiscount));
    const newNote=buildSaleNote(saleDisplayNote(sale),newBase,newTotal);
    const {error}=await sb.rpc('app_delete_sale_line',{p_pin:state.pinCode,p_sale_id:saleId,p_line_id:lineId,p_new_note:newNote});
    if(error){ notify('Suppression : '+error.message,'error'); return; }
    await loadAll(); renderHistory(); notify('Ligne supprimée de la vente.');
  }

  function renderClients(){
    const clients=state.clients.slice().sort((a,b)=>Number(a.client_number)-Number(b.client_number));
    const loyaltyPct=loyaltyPercent(), loyaltyPctText=percentLabel(loyaltyPct);
    const settingsWarning=state.settingsError?`<div class="alert error">Le réglage du pourcentage fidélité n’est pas encore disponible dans Supabase. Exécute <strong>supabase/update_v1.9_loyalty_rate.sql</strong>. En attendant, l’application utilise 10 %.</div>`:'';
    document.getElementById('view').innerHTML=`<div class="admin-head"><div><h1 style="margin:0 0 5px">Fichier clients</h1><p class="muted" style="margin:0">Les anciens passages de septembre ne sont pas transformés en clients. Le compteur commence avec les nouvelles ventes liées à une fiche client.</p></div><button id="addClient" class="primary" ${state.clientError?'disabled':''}>+ Nouveau client</button></div>${state.clientError?`<div class="alert error">Le fichier clients n’est pas encore disponible : ${esc(state.clientError)}. Exécute <strong>supabase/update_v1.8_clients.sql</strong>.</div>`:`${settingsWarning}<section class="loyalty-settings"><div><strong>Remise fidélité à partir du 5e RDV</strong><span>Ce taux s’applique automatiquement au 5e RDV et aux suivants.</span></div><div class="loyalty-rate-control"><input id="loyaltyRate" type="number" min="0" max="100" step="0.5" value="${loyaltyPct}" ${state.settingsError?'disabled':''}><span>%</span><button id="saveLoyaltyRate" class="secondary" type="button" ${state.settingsError?'disabled':''}>Enregistrer</button></div></section><div class="client-search"><input id="clientSearch" type="search" placeholder="Rechercher par nom, n° client, e-mail ou téléphone…"></div><div class="client-list">${clients.length?clients.map(c=>clientCard(c)).join(''):'<div class="empty">Aucun client. Le premier créé recevra le numéro CL0001.</div>'}</div>`}`;
    const add=document.getElementById('addClient'); if(add) add.onclick=()=>openClientModal();
    const saveRate=document.getElementById('saveLoyaltyRate'); if(saveRate) saveRate.onclick=saveLoyaltyRate;
    document.querySelectorAll('[data-edit-client]').forEach(b=>b.onclick=()=>openClientModal(state.clients.find(c=>c.id===b.dataset.editClient)));
    document.querySelectorAll('[data-view-client]').forEach(b=>b.onclick=()=>openClientSheet(b.dataset.viewClient));
    document.querySelectorAll('[data-delete-client]').forEach(b=>b.onclick=()=>deleteOrMergeClient(b.dataset.deleteClient));
    const search=document.getElementById('clientSearch');
    if(search){
      const normalizeSearch=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
      const applyClientSearch=()=>{
        const q=normalizeSearch(search.value);
        const tokens=q.split(/\s+/).filter(Boolean);
        let visible=0;
        document.querySelectorAll('.client-card').forEach(card=>{
          const haystack=normalizeSearch(card.dataset.search||'');
          const match=!tokens.length || tokens.every(token=>haystack.includes(token));
          card.classList.toggle('filtered-out',!match);
          if(match) visible++;
        });
        let empty=document.getElementById('clientSearchEmpty');
        if(!empty){
          empty=document.createElement('div');
          empty.id='clientSearchEmpty';
          empty.className='empty client-search-empty-list filtered-out';
          empty.textContent='Aucun client ne correspond à cette recherche.';
          document.querySelector('.client-list')?.appendChild(empty);
        }
        empty.classList.toggle('filtered-out',visible>0 || !tokens.length);
      };
      search.oninput=applyClientSearch;
      search.onsearch=applyClientSearch;
    }
  }
  async function saveLoyaltyRate(){
    const input=document.getElementById('loyaltyRate');
    const value=Number(String(input?.value??'').replace(',','.'));
    if(!Number.isFinite(value)||value<0||value>100){ notify('Indique un pourcentage compris entre 0 et 100.','error'); return; }
    const rate=Math.round(value*100)/100;
    const btn=document.getElementById('saveLoyaltyRate'); if(btn){btn.disabled=true;btn.textContent='Enregistrement…';}
    const {error}=await sb.rpc('app_set_loyalty',{p_pin:state.pinCode,p_rate:rate});
    if(error){ notify('Réglage fidélité : '+error.message,'error'); if(btn){btn.disabled=false;btn.textContent='Enregistrer';} return; }
    state.loyaltyDiscountPercent=rate; state.settingsError=null; renderClients(); notify(`Remise fidélité réglée à ${percentLabel(rate)} %.`);
  }
  function clientCard(c){
    const n=clientAppointmentCount(c.id), active=n>=5, pct=percentLabel(loyaltyPercent());
    const search=[clientCode(c),c.first_name||'',c.last_name||'',clientName(c),c.email||'',c.phone||''].join(' ');
    return `<article class="client-card" data-search="${esc(search)}"><div class="client-number">${esc(clientCode(c))}</div><div class="client-card-main"><strong>${esc(clientName(c))}</strong><span>${esc(c.email||'Pas d’e-mail')}${c.phone?' · '+esc(c.phone):' · Pas de téléphone'}</span></div><div class="client-rdv ${active?'active':''}"><strong>${n} RDV</strong><span>${active?`−${pct} % actif`:`${Math.max(0,5-n)} avant −${pct} %`}</span></div><div class="client-card-actions"><button class="secondary client-file-btn" type="button" data-view-client="${c.id}">Voir la fiche</button><button class="icon-btn" type="button" data-edit-client="${c.id}" title="Modifier les coordonnées">✎</button><button class="icon-btn client-delete-btn" type="button" data-delete-client="${c.id}" title="Supprimer un doublon">🗑</button></div></article>`;
  }
  async function deleteOrMergeClient(clientId){
    const client=state.clients.find(c=>c.id===clientId); if(!client)return;
    const linkedSales=state.sales.filter(s=>s.client_id===clientId);
    if(linkedSales.length===0){
      if(!confirm(`Supprimer définitivement le doublon « ${clientCode(client)} - ${clientName(client)} » ?\n\nCette fiche ne possède aucune vente liée.`)) return;
      const {data,error}=await sb.rpc('app_merge_delete_client',{p_pin:state.pinCode,p_delete_client_id:clientId,p_keep_client_id:null});
      if(error){ notify('Suppression client : '+error.message,'error'); return; }
      if(state.selectedClientId===clientId) state.selectedClientId=null;
      await loadAll(false); renderClients(); notify('Doublon client supprimé.');
      return;
    }
    openMergeClientModal(client,linkedSales.length);
  }

  function openMergeClientModal(duplicate,saleCount){
    const others=state.clients.filter(c=>c.id!==duplicate.id).sort((a,b)=>Number(a.client_number)-Number(b.client_number));
    if(!others.length){ notify('Impossible de supprimer cette fiche : elle possède des ventes et aucun autre client ne peut les recevoir.','error'); return; }
    const wrap=document.createElement('div'); wrap.className='modal-backdrop';
    wrap.innerHTML=`<form class="modal client-merge-modal" id="mergeClientForm"><div class="modal-head"><div><p class="eyebrow">DOUBLON CLIENT</p><h2>Supprimer ${esc(clientCode(duplicate)+' - '+clientName(duplicate))}</h2></div><button type="button" id="closeMergeClient" class="secondary">×</button></div>
      <div class="alert merge-info">Cette fiche possède <strong>${saleCount} vente${saleCount>1?'s':''}</strong>. Pour ne rien perdre, choisis la fiche cliente correcte à conserver. Toutes les ventes, prestations, notes techniques et le compteur de fidélité seront regroupés sur celle-ci.</div>
      <label>Fiche cliente à conserver<select id="keepClient" required><option value="">Sélectionner…</option>${others.map(c=>`<option value="${c.id}">${esc(clientCode(c)+' - '+clientName(c))}</option>`).join('')}</select></label>
      <div id="mergeClientMsg"></div><div class="modal-actions"><button type="button" id="cancelMergeClient" class="secondary">Annuler</button><button type="submit" class="danger-btn">Transférer et supprimer le doublon</button></div></form>`;
    document.body.appendChild(wrap);
    const close=()=>wrap.remove();
    document.getElementById('closeMergeClient').onclick=close; document.getElementById('cancelMergeClient').onclick=close; wrap.onclick=e=>{if(e.target===wrap)close();};
    document.getElementById('mergeClientForm').onsubmit=async e=>{
      e.preventDefault();
      const keepId=document.getElementById('keepClient').value;
      const keep=state.clients.find(c=>c.id===keepId);
      const msg=document.getElementById('mergeClientMsg');
      if(!keep){ msg.innerHTML='<div class="alert error">Sélectionne la fiche cliente à conserver.</div>'; return; }
      if(!confirm(`Confirmer la fusion ?\n\nLes ${saleCount} vente${saleCount>1?'s':''} de ${clientCode(duplicate)} - ${clientName(duplicate)} seront transférées vers ${clientCode(keep)} - ${clientName(keep)}, puis le doublon sera supprimé.`)) return;
      const btn=e.submitter; btn.disabled=true; btn.textContent='Fusion en cours…';
      const {data,error}=await sb.rpc('app_merge_delete_client',{p_pin:state.pinCode,p_delete_client_id:duplicate.id,p_keep_client_id:keep.id});
      if(error){ msg.innerHTML=`<div class="alert error">${esc(error.message)}</div>`; btn.disabled=false; btn.textContent='Transférer et supprimer le doublon'; return; }
      if(state.selectedClientId===duplicate.id) state.selectedClientId=keep.id;
      close(); await loadAll(false); renderClients();
      const moved=Number(data?.moved_sales??saleCount);
      notify(`Doublon supprimé · ${moved} vente${moved>1?'s':''} transférée${moved>1?'s':''}.`);
    };
  }

  function clientPrestationEntries(clientId){
    const entries=[];
    state.sales.filter(s=>s.client_id===clientId).forEach(s=>{
      (s.sale_lines||[]).forEach(l=>{
        if(l.type_snapshot==='prestation') entries.push({sale:s,line:l});
      });
    });
    return entries.sort((a,b)=>new Date(b.sale.sale_date)-new Date(a.sale.sale_date) || new Date(b.sale.created_at||b.sale.sale_date)-new Date(a.sale.created_at||a.sale.sale_date));
  }
  function clientPrestationSummary(clientId){
    const counts=new Map();
    clientPrestationEntries(clientId).forEach(({line})=>{
      const name=String(line.name_snapshot||'Prestation').trim()||'Prestation';
      counts.set(name,(counts.get(name)||0)+(Number(line.quantity)||0));
    });
    return [...counts.entries()].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0],'fr',{sensitivity:'base'}));
  }
  function clientEntryDate(sale){
    const d=new Date(sale.sale_date);
    return new Intl.DateTimeFormat('fr-BE',{day:'2-digit',month:'2-digit',year:'numeric'}).format(d);
  }
  function openClientSheet(clientId){
    const client=state.clients.find(c=>c.id===clientId); if(!client)return;
    const entries=clientPrestationEntries(clientId), summary=clientPrestationSummary(clientId), rdv=clientAppointmentCount(clientId), pct=percentLabel(loyaltyPercent());
    const wrap=document.createElement('div'); wrap.className='modal-backdrop client-sheet-backdrop';
    wrap.innerHTML=`<div class="modal client-sheet-modal"><div class="modal-head client-sheet-head"><div><p class="eyebrow">FICHE CLIENTE</p><h2>${esc(clientCode(client)+' - '+clientName(client))}</h2><p class="client-sheet-contact">${esc(client.email||'Pas d’e-mail')}${client.phone?' · '+esc(client.phone):' · Pas de téléphone'}</p></div><button type="button" id="closeClientSheet" class="secondary">×</button></div>
      <div class="client-sheet-metrics"><div><span>RDV</span><strong>${rdv}</strong></div><div><span>Prestations</span><strong>${entries.reduce((a,e)=>a+(Number(e.line.quantity)||0),0)}</strong></div><div><span>Fidélité</span><strong>${rdv>=5?'−'+pct+' %':Math.max(0,5-rdv)+' avant remise'}</strong></div></div>
      <section class="client-sheet-section"><div class="client-sheet-section-head"><div><h3>Aperçu des prestations</h3><p>Nombre réalisé par type pour cette cliente.</p></div></div><div class="client-summary-grid">${summary.length?summary.map(([name,count])=>`<div class="client-summary-chip"><span>${esc(name)}</span><strong>${count}</strong></div>`).join(''):'<div class="empty">Aucune prestation enregistrée pour cette cliente.</div>'}</div></section>
      <section class="client-sheet-section"><div class="client-sheet-section-head"><div><h3>Historique des prestations</h3><p>La note peut être ajoutée ou modifiée après le rendez-vous.</p></div></div><div class="client-prestation-list">${entries.length?entries.map(({sale,line})=>`<article class="client-prestation-entry"><div class="client-prestation-date"><strong>${clientEntryDate(sale)}</strong><span>${new Intl.DateTimeFormat('fr-BE',{hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(sale.created_at||sale.sale_date))}</span></div><div class="client-prestation-main"><strong>${esc(line.name_snapshot)}</strong><small>${line.quantity>1?`${line.quantity} × `:''}${euro(line.unit_price)}</small><div class="client-prestation-memo ${line.prestation_note?'has-note':''}">${line.prestation_note?`<span>📝 ${esc(line.prestation_note)}</span>`:'<span>Aucune note technique encodée.</span>'}</div></div><button class="secondary client-note-btn" type="button" data-edit-prestation-note="${line.id}" data-sale-id="${sale.id}">${line.prestation_note?'Modifier la note':'+ Ajouter une note'}</button></article>`).join(''):'<div class="empty">Aucune prestation enregistrée pour cette cliente.</div>'}</div></section>
      <div class="modal-actions client-sheet-actions"><button type="button" id="editClientFromSheet" class="secondary">Modifier les coordonnées</button><button type="button" id="closeClientSheetBottom" class="primary">Fermer</button></div></div>`;
    document.body.appendChild(wrap);
    const close=()=>wrap.remove();
    document.getElementById('closeClientSheet').onclick=close; document.getElementById('closeClientSheetBottom').onclick=close; wrap.onclick=e=>{if(e.target===wrap)close();};
    document.getElementById('editClientFromSheet').onclick=()=>{close();openClientModal(client);};
    wrap.querySelectorAll('[data-edit-prestation-note]').forEach(b=>b.onclick=()=>openPrestationNoteModal(b.dataset.editPrestationNote,clientId,wrap));
  }
  function openPrestationNoteModal(lineId,clientId,parentSheet=null){
    let line=null;
    for(const s of state.sales){ const found=(s.sale_lines||[]).find(l=>l.id===lineId); if(found){line=found;break;} }
    if(!line)return;
    const wrap=document.createElement('div'); wrap.className='modal-backdrop note-modal-backdrop';
    wrap.innerHTML=`<form class="modal note-modal" id="prestationNoteForm"><div class="modal-head"><div><h2>Note de prestation</h2><p class="client-modal-code">${esc(line.name_snapshot)}</p></div><button type="button" id="closePrestationNote" class="secondary">×</button></div><label>Détails techniques<textarea id="prestationNoteText" maxlength="2000" autofocus placeholder="Ex. longueur 10–12 mm, couleur brun, courbure C, style naturel…">${esc(line.prestation_note||'')}</textarea></label><p class="muted note-help">Cette note sera visible dans la fiche cliente et pourra être modifiée à tout moment.</p><div id="prestationNoteMsg"></div><div class="modal-actions"><button type="button" id="cancelPrestationNote" class="secondary">Annuler</button><button type="submit" class="primary">Enregistrer la note</button></div></form>`;
    document.body.appendChild(wrap);
    const close=()=>wrap.remove(); document.getElementById('closePrestationNote').onclick=close; document.getElementById('cancelPrestationNote').onclick=close; wrap.onclick=e=>{if(e.target===wrap)close();};
    setTimeout(()=>document.getElementById('prestationNoteText')?.focus(),30);
    document.getElementById('prestationNoteForm').onsubmit=async e=>{
      e.preventDefault(); const btn=e.submitter; btn.disabled=true; btn.textContent='Enregistrement…'; const note=document.getElementById('prestationNoteText').value.trim();
      const {error}=await sb.rpc('app_update_sale_line_note',{p_pin:state.pinCode,p_line_id:lineId,p_note:note});
      if(error){ document.getElementById('prestationNoteMsg').innerHTML=`<div class="alert error">${esc(error.message)}<br><small>Si la fonction n’existe pas encore, exécute supabase/update_v1.19_client_notes.sql.</small></div>`; btn.disabled=false; btn.textContent='Enregistrer la note'; return; }
      close(); await loadAll(false); if(parentSheet&&parentSheet.isConnected) parentSheet.remove(); openClientSheet(clientId); notify(note?'Note de prestation enregistrée.':'Note de prestation effacée.');
    };
  }

  function openClientModal(client=null,{selectAfter=false}={}){
    const wrap=document.createElement('div'); wrap.className='modal-backdrop';
    wrap.innerHTML=`<form class="modal client-modal" id="clientForm"><div class="modal-head"><div><h2>${client?'Modifier le client':'Nouveau client'}</h2>${client?`<p class="client-modal-code">${esc(clientCode(client))}</p>`:'<p class="client-modal-code">Le numéro sera attribué automatiquement.</p>'}</div><button type="button" id="closeClientModal" class="secondary">×</button></div><div class="form-grid"><label>Prénom<input id="cFirstName" required autocomplete="given-name" value="${esc(client?.first_name||'')}"></label><label>Nom<input id="cLastName" required autocomplete="family-name" value="${esc(client?.last_name||'')}"></label><label>E-mail<input id="cEmail" type="email" autocomplete="email" value="${esc(client?.email||'')}"></label><label>Téléphone<input id="cPhone" type="tel" autocomplete="tel" value="${esc(client?.phone||'')}"></label></div><div id="clientFormMsg"></div><div class="modal-actions"><button type="button" id="cancelClientModal" class="secondary">Annuler</button><button class="primary" type="submit">${client?'Enregistrer':'Créer le client'}</button></div></form>`;
    document.body.appendChild(wrap);
    const close=()=>wrap.remove(); document.getElementById('closeClientModal').onclick=close; document.getElementById('cancelClientModal').onclick=close; wrap.onclick=e=>{if(e.target===wrap)close();};
    document.getElementById('clientForm').onsubmit=async e=>{
      e.preventDefault(); const btn=e.submitter; btn.disabled=true; btn.textContent='Enregistrement…';
      const row={first_name:document.getElementById('cFirstName').value.trim(),last_name:document.getElementById('cLastName').value.trim(),email:document.getElementById('cEmail').value.trim()||null,phone:document.getElementById('cPhone').value.trim()||null};
      const {data,error}=await sb.rpc('app_save_client',{p_pin:state.pinCode,p_client_id:client?.id||null,p_client:row});
      if(error){document.getElementById('clientFormMsg').innerHTML=`<div class="alert error">${esc(error.message)}</div>`;btn.disabled=false;btn.textContent=client?'Enregistrer':'Créer le client';return;}
      close(); await loadAll();
      if(selectAfter){ state.selectedClientId=data.id; state.payment=null; state.manualTotal=null; state.view='sale'; render(); notify(`${clientCode(data)} - ${clientName(data)} créé et sélectionné.`); }
      else { state.view='clients'; render(); notify(client?'Fiche client modifiée.':`${clientCode(data)} - ${clientName(data)} créé.`); }
    };
  }

  async function imageFileToDataUrl(file){
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onerror=()=>reject(new Error('Impossible de lire l’image.'));
      reader.onload=()=>{
        const img=new Image();
        img.onerror=()=>reject(new Error('Format d’image non reconnu.'));
        img.onload=()=>{
          const max=900, scale=Math.min(1,max/Math.max(img.width,img.height));
          const canvas=document.createElement('canvas');
          canvas.width=Math.max(1,Math.round(img.width*scale));
          canvas.height=Math.max(1,Math.round(img.height*scale));
          const ctx=canvas.getContext('2d');
          ctx.drawImage(img,0,0,canvas.width,canvas.height);
          resolve(canvas.toDataURL('image/jpeg',0.82));
        };
        img.src=reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function renderCatalogAdmin(){
    const prest=state.catalog.filter(x=>x.type==='prestation').sort((a,b)=>a.sort_order-b.sort_order), prod=state.catalog.filter(x=>x.type==='produit').sort((a,b)=>a.sort_order-b.sort_order);
    document.getElementById('view').innerHTML=`<div class="admin-head"><div><h1 style="margin:0 0 5px">Catalogue</h1><p class="muted" style="margin:0">Ajoute tes produits et modifie l’ordre d’affichage.</p></div><button id="addItem" class="primary">+ Ajouter</button></div>${adminSection('Prestations',prest)}${adminSection('Produits',prod)}`;
    document.getElementById('addItem').onclick=()=>openItemModal(); document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>openItemModal(state.catalog.find(x=>x.id===b.dataset.edit))); document.querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>deleteItem(b.dataset.delete)); document.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>moveItem(b.dataset.up,-1)); document.querySelectorAll('[data-down]').forEach(b=>b.onclick=()=>moveItem(b.dataset.down,1));
  }
  function adminSection(title,items){ return `<section style="margin-top:18px"><h2>${title}</h2><div class="admin-list">${items.length?items.map((x,i)=>`<div class="admin-item"><div class="thumb">${x.image_url?`<img src="${esc(x.image_url)}" alt="">`:''}</div><div class="admin-main"><strong>${esc(x.name)}</strong><span>${euro(x.price)}${x.type==='prestation'&&x.duration_minutes?' · '+durationLabel(x.duration_minutes):''}${x.is_solo?' · seul sur la ligne':''}</span></div><div class="admin-actions"><button class="icon-btn" data-up="${x.id}" title="Monter" ${i===0?'disabled':''}>↑</button><button class="icon-btn" data-down="${x.id}" title="Descendre" ${i===items.length-1?'disabled':''}>↓</button><button class="icon-btn" data-edit="${x.id}" title="Modifier">✎</button><button class="icon-btn" data-delete="${x.id}" title="Supprimer">×</button></div></div>`).join(''):'<div class="empty">Aucun élément.</div>'}</div></section>`; }

  function openItemModal(item=null){
    const wrap=document.createElement('div'); wrap.className='modal-backdrop'; wrap.innerHTML=`<form class="modal" id="itemForm"><div class="modal-head"><h2>${item?'Modifier':'Ajouter'} un élément</h2><button type="button" id="closeModal" class="secondary">×</button></div><div class="form-grid">
      <label>Type<select id="fType"><option value="prestation">Prestation</option><option value="produit">Produit</option></select></label><label>Nom<input id="fName" required value="${esc(item?.name||'')}"></label><label>Prix (€)<input id="fPrice" required type="number" min="0" step="0.01" value="${item?.price??''}"></label><label>Durée (minutes)<input id="fDuration" type="number" min="0" step="5" value="${item?.duration_minutes??0}"></label><label class="check-row span2"><input id="fSolo" type="checkbox" ${item?.is_solo?'checked':''}> Afficher seul sur une ligne</label>
      <div class="span2"><label>Image depuis le PC</label><div class="image-row" style="margin-top:7px"><div class="image-preview" id="preview">${item?.image_url?`<img src="${esc(item.image_url)}" alt="">`:'Aucune image'}</div><div><input id="fImage" type="file" accept="image/png,image/jpeg,image/webp"><p class="muted" style="font-size:12px">L’image sera optimisée et enregistrée avec le catalogue.</p></div></div></div></div><div id="formMsg"></div><div class="modal-actions"><button type="button" id="cancelModal" class="secondary">Annuler</button><button class="primary" type="submit">Enregistrer</button></div></form>`;
    document.body.appendChild(wrap); const type=document.getElementById('fType'); type.value=item?.type||'prestation'; const close=()=>wrap.remove(); document.getElementById('closeModal').onclick=close; document.getElementById('cancelModal').onclick=close; wrap.onclick=e=>{if(e.target===wrap)close();}; const file=document.getElementById('fImage'); file.onchange=()=>{ if(!file.files[0])return; document.getElementById('preview').innerHTML=`<img src="${URL.createObjectURL(file.files[0])}" alt="">`; };
    document.getElementById('itemForm').onsubmit=async e=>{ e.preventDefault(); const btn=e.submitter; btn.disabled=true;btn.textContent='Enregistrement…';let imageUrl=item?.image_url||null; if(file.files[0]){ try{ imageUrl=await imageFileToDataUrl(file.files[0]); }catch(err){document.getElementById('formMsg').innerHTML=`<div class="alert error">${esc(err.message)}</div>`;btn.disabled=false;btn.textContent='Enregistrer';return;} }
      const typeVal=type.value; const siblings=state.catalog.filter(x=>x.type===typeVal); const row={type:typeVal,name:document.getElementById('fName').value.trim(),price:Number(document.getElementById('fPrice').value),duration_minutes:typeVal==='prestation'?Number(document.getElementById('fDuration').value||0):0,is_solo:document.getElementById('fSolo').checked,image_url:imageUrl,sort_order:item?.sort_order ?? siblings.length}; const res=await sb.rpc('app_save_catalog',{p_pin:state.pinCode,p_item_id:item?.id||null,p_item:row}); if(res.error){document.getElementById('formMsg').innerHTML=`<div class="alert error">${esc(res.error.message)}</div>`;btn.disabled=false;btn.textContent='Enregistrer';return;} close();await loadAll();renderCatalogAdmin();notify(item?'Élément modifié.':'Élément ajouté.'); };
  }
  async function deleteItem(id){ const item=state.catalog.find(x=>x.id===id); if(!item||!confirm(`Supprimer « ${item.name} » ?`))return; const {error}=await sb.rpc('app_delete_catalog',{p_pin:state.pinCode,p_item_id:id}); if(error){notify(error.message,'error');return;}await loadAll();renderCatalogAdmin();notify('Élément supprimé.'); }
  async function moveItem(id,delta){ const item=state.catalog.find(x=>x.id===id); if(!item)return; const group=state.catalog.filter(x=>x.type===item.type).sort((a,b)=>a.sort_order-b.sort_order), i=group.findIndex(x=>x.id===id), j=i+delta;if(j<0||j>=group.length)return; const other=group[j],a=item.sort_order,b=other.sort_order; const {error}=await sb.rpc('app_move_catalog',{p_pin:state.pinCode,p_item_a:item.id,p_order_a:b,p_item_b:other.id,p_order_b:a}); if(error){notify(error.message,'error');return;}await loadAll();renderCatalogAdmin(); }

  init().catch(err=>{ app.innerHTML=`<div class="center-screen"><div class="auth-card"><h1>Erreur de démarrage</h1><div class="alert error">${esc(err.message)}</div><p class="muted">Recharge la page. Si le problème persiste, vérifie la connexion Internet.</p></div></div>`; });
})();
