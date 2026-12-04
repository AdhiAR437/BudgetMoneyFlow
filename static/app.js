
(async()=>{const $=id=>document.getElementById(id), keys={income:'Income',recurring:'Recurring expense',other:'Other expense',family:'Family support',invest:'Investment contribution',withdraw:'Investment withdrawal',lend:'Money lent',repay:'Loan repayment received'}, cats={income:['Salary','Freelance','Bonus','Interest','Other income'],recurring:['Rent','EMI','Utilities','Mobile / internet','Insurance','Subscriptions','Gym','Transport','Other recurring'],other:['Groceries','Food / dining','Transport','Shopping','Health','Entertainment','Travel','Education','Gifts','Miscellaneous'],family:['Home support','Parents','Family transfer','Other support'],invest:['FD','RD','Mutual funds','Gold','Shares','ETF','PPF','NPS','Bonds','Other investment'],withdraw:['FD','RD','Mutual funds','Gold','Shares','ETF','PPF','NPS','Bonds','Other investment'],lend:['Personal loan'],repay:['Personal loan']}, planKeys=['income','recurring','other','family','invest','lend'], colors=['#73d9be','#80a9f6','#f6ce80','#bd9df5','#f49b99'];const storageKey='moneyflow-personal-v1';let data={transactions:[],plans:{}},editing=null,staged=null;let persistent=false;const today=()=>{let d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};let month=today().slice(0,7);const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(Math.round((n||0)*100)/100), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), total=(arr,k)=>arr.reduce((a,t)=>a+(t.type===k?t.amount:0),0), byMonth=m=>data.transactions.filter(t=>t.date.slice(0,7)===m), personKey=s=>s.trim().toLowerCase(), prior=(m,i=1)=>{let [y,mo]=m.split('-').map(Number),d=new Date(y,mo-1-i,1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`}, uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2), msg=s=>$('status').textContent=s;
function validate(d){if(!d||!Array.isArray(d.transactions)||!d.plans||typeof d.plans!=='object'||Array.isArray(d.plans))throw Error('Invalid backup structure');const seen=new Set();for(const t of d.transactions){if(!t||typeof t.id!=='string'||seen.has(t.id)||!Object.hasOwn(keys,t.type)||typeof t.category!=='string'||!t.category.trim()||t.category.length>100||typeof t.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(t.date)||!Number.isFinite(Date.parse(t.date))||new Date(t.date).toISOString().slice(0,10)!==t.date||!Number.isFinite(t.amount)||t.amount<=0||t.amount>1e11||typeof t.note!=='string'||typeof t.person!=='string'||(['lend','repay'].includes(t.type)&&!t.person.trim()))throw Error('Invalid transaction in backup');seen.add(t.id)}for(const [m,p] of Object.entries(d.plans)){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)||!p||typeof p!=='object')throw Error('Invalid budget');for(const k of planKeys)if(p[k]!=null&&(!Number.isFinite(p[k])||p[k]<0))throw Error('Invalid budget amount')}return d}
let revision=0,lastSaved=null;
try{const r=await fetch('/api/state',{cache:'no-store'});if(!r.ok)throw Error('Database unavailable');const state=await r.json();revision=state.revision;data={transactions:state.transactions,plans:state.plans,openingBalances:state.openingBalances};lastSaved=structuredClone(data);persistent=true;}catch(e){document.querySelector('main').inert=true;const alert=document.createElement('p');alert.style.padding='20px';alert.textContent='Cannot load local database. Check the MoneyFlow terminal and reload this page. No edits are allowed.';document.body.prepend(alert);return;}
async function persist(){const main=document.querySelector('main');main.inert=true;try{const r=await fetch('/api/state',{method:'PUT',headers:{'Content-Type':'application/json','X-MoneyFlow-Local':'1'},body:JSON.stringify({...data,revision})});const result=await r.json();if(!r.ok)throw Error(result.detail||'Save failed');revision=result.revision;lastSaved=structuredClone(data);persistent=true;return true;}catch(e){data=structuredClone(lastSaved);persistent=false;loadPlan();render();msg('Not saved: '+e.message);return false;}finally{main.inert=false;storageLabel();}}
function storageLabel(){$('storage').textContent=persistent?'Local SQLite database • saved on this PC':'Last save failed • reload before continuing';}

function metric(label,val,cl='',sub=''){return `<div class="metric"><small>${esc(label)}</small><strong class="${cl}">${money(val)}</strong><small>${esc(sub)}</small></div>`}function bar(label,val,max,cl=''){return `<div class="row"><span>${esc(label)}</span><b class="${cl}">${money(val)}</b></div><div class="bar"><i style="width:${max>0?Math.min(100,Math.max(0,val/max*100)):0}%"></i></div>`}function empty(t='No records yet.'){return `<p class="empty">${esc(t)}</p>`}function row(label,value,cl=''){return `<div class="row"><span>${esc(label)}</span><b class="${cl}">${money(value)}</b></div>`}function summarize(a){let s={};Object.keys(keys).forEach(k=>s[k]=total(a,k));s.expenses=s.recurring+s.other;s.out=s.expenses+s.family+s.invest+s.lend;s.in=s.income+s.repay+s.withdraw;s.net=s.in-s.out;return s}function tab(id){document.querySelectorAll('.section').forEach(e=>e.classList.toggle('active',e.id===id));document.querySelectorAll('[data-tab]').forEach(e=>e.classList.toggle('active',e.dataset.tab===id))}function types(){for(const [k,v] of Object.entries(keys)){for(const id of ['type','filter']){let o=document.createElement('option');o.value=k;o.textContent=v;$(id).append(o)}}}function options(){let t=$('type').value;$('category').innerHTML=[...new Set([...cats[t],...data.transactions.filter(x=>x.type===t).map(x=>x.category)])].map(c=>`<option>${esc(c)}</option>`).join('');const lending = t === 'lend', repaying = t === 'repay';
  $('personlabel').hidden = !lending;
  $('personlabel').style.display = lending ? 'grid' : 'none';
  $('person').required = lending;
  $('repaypersonlabel').hidden = !repaying;
  $('repaypersonlabel').style.display = repaying ? 'grid' : 'none';
  $('repayperson').required = repaying;
  if (repaying) loadRepaymentBorrowers();
}
function reset(){editing=null;$('entry').reset();$('date').value=month===today().slice(0,7)?today():month+'-01';$('type').value='other';options();$('entrytitle').textContent='Add transaction';$('save').textContent='Save transaction'}function edit(id){let t=data.transactions.find(x=>x.id===id);if(!t)return;editing=id;tab('ledger');$('date').value=t.date;$('amount').value=t.amount;$('type').value=t.type;options();$('category').value=t.category;if(t.type==='repay')$('repayperson').value=personKey(t.person);else $('person').value=t.person;$('note').value=t.note;$('entrytitle').textContent='Edit transaction';$('save').textContent='Update transaction';$('entrypanel').scrollIntoView({block:'nearest'})}
function borrowerTotals(excludedId) {
  const borrowers = new Map();
  for (const transaction of data.transactions) {
    if (!['lend', 'repay'].includes(transaction.type) || transaction.id === excludedId) continue;
    const key = personKey(transaction.person);
    const borrower = borrowers.get(key) ?? {name: transaction.person, lend: 0, repay: 0};
    borrower[transaction.type] += Math.round(transaction.amount * 100);
    borrowers.set(key, borrower);
  }
  return borrowers;
}

function loadRepaymentBorrowers() {
  const select = $('repayperson');
  const selected = select.value;
  const original = data.transactions.find(t => t.id === editing && t.type === 'repay');
  const borrowers = borrowerTotals(original?.id);
  const options = new Map([...borrowers].filter(([, borrower]) => borrower.lend > borrower.repay));
  if (original && !options.has(personKey(original.person))) {
    options.set(personKey(original.person), {name: original.person});
  }
  select.replaceChildren(new Option(options.size ? 'Select a borrower' : 'No pending borrowers', ''));
  for (const [key, borrower] of options) select.add(new Option(borrower.name, key));
  select.value = options.has(selected) ? selected : '';
}

function renderLending(summary) {
  const borrowers = borrowerTotals();
  const outstanding = [...borrowers.values()].reduce((sum, {lend, repay}) => sum + Math.max(0, lend - repay), 0);
  $('loanmetrics').innerHTML = metric('Lent this month', summary.lend) +
    metric('Repaid this month', summary.repay, 'good') +
    metric('Total outstanding', outstanding / 100, 'gold', 'All borrowers');
  $('loantable').innerHTML = borrowers.size
    ? '<table><thead><tr><th>Borrower</th><th>Lent</th><th>Repaid</th><th>Balance</th><th>Status</th><th>Actions</th></tr></thead><tbody>' +
      [...borrowers].map(([key, borrower]) => {
        const balance = borrower.lend - borrower.repay;
        const status = balance < 0 ? 'Review' : balance > 0 ? 'Pending' : 'Settled';
        const color = balance < 0 ? 'bad' : balance > 0 ? 'gold' : 'good';
        const action = balance > 0
          ? `<button type="button" class="mini" data-repay="${esc(key)}">Record repayment</button>`
          : '';
        return `<tr><td>${esc(borrower.name)}</td><td>${money(borrower.lend / 100)}</td>
          <td>${money(borrower.repay / 100)}</td><td>${money(balance / 100)}</td>
          <td class="${color}">${status}</td><td>${action}</td></tr>`;
      }).join('') + '</tbody></table>'
    : empty('Record money lent to start tracking borrowers.');
  if ($('type').value === 'repay') loadRepaymentBorrowers();
}

function renderBalance(transactions) {
  const cutoff = today();
  const recorded = transactions.filter(t => t.date <= cutoff);
  const summary = summarize(recorded);
  const opening = data.openingBalances[month];
  const balanceLabel = month === cutoff.slice(0, 7) ? 'Estimated current balance' : 'Estimated month-end balance';
  const canEstimate = opening !== undefined && month <= cutoff.slice(0, 7);
  const balance = opening + summary.net;
  const current = canEstimate
    ? metric(balanceLabel, balance, balance < -0.005 ? 'bad' : 'good', 'Opening balance + cash in − cash out')
    : `<div class="metric"><small>${balanceLabel}</small><strong>—</strong><small>${opening === undefined ? 'Save an opening balance' : 'Available once the month begins'}</small></div>`;
  const openingMetric = opening === undefined
    ? '<div class="metric"><small>Opening balance</small><strong>—</strong></div>'
    : metric('Opening balance', opening);
  $('balancemetrics').innerHTML = current + openingMetric +
    metric('Personal expenses', summary.expenses, '', 'Recurring + other') +
    metric('Total cash out', summary.out, '', 'Includes family support, investments and lending');

  if (opening === undefined) {
    $('balanceresult').innerHTML = '';
    return;
  }
  const payday = recorded
    .filter(t => t.type === 'income' && t.category === 'Salary')
    .map(t => t.date).sort()[0];
  if (!payday) {
    $('balanceresult').innerHTML = '';
    return;
  }
  const beforePayday = opening + summarize(recorded.filter(t => t.date < payday)).net;
  $('balanceresult').innerHTML = row('Estimated balance before payday', beforePayday,
    beforePayday < -0.005 ? 'bad' : 'good') + `<small>Uses transactions dated before ${esc(payday)}.</small>`;
}

function render(){let a=byMonth(month),s=summarize(a),p=data.plans[month]||{};renderBalance(a); $('metrics').innerHTML=metric('Income',s.income,'good','Salary + other earned income')+metric('Personal expenses',s.expenses,'','Recurring + other')+metric('Family support',s.family,'','Separate allocation')+metric('Invested',s.invest,'gold','Gross contributions')+metric('Cash outflow',s.out,'','All deductions')+metric('Net cash movement',s.net,s.net>=0?'good':'bad','Includes repayments / withdrawals');let mix=[['Recurring',s.recurring],['Other expenses',s.other],['Family',s.family],['Investments',s.invest],['Lent',s.lend]];let pos=0,stops=mix.map((v,i)=>{let start=pos;pos+=s.out?v[1]/s.out*100:0;return `${colors[i]} ${start}% ${pos}%`});$('mix').innerHTML=`<div class="donut" data-label="${esc(money(s.out))}" style="background:${s.out?'conic-gradient('+stops.join(',')+')':'#2c3b52'}"></div><div class="legend">${mix.map((v,i)=>`<div class="row"><span><i class="dot" style="background:${colors[i]}"></i>${v[0]}</span><b>${money(v[1])}</b></div>`).join('')}</div>`;let grouped=Object.create(null);a.filter(t=>['recurring','other'].includes(t.type)).forEach(t=>grouped[t.category]=(grouped[t.category]||0)+t.amount);let sorted=Object.entries(grouped).sort((a,b)=>b[1]-a[1]);$('categories').innerHTML=sorted.length?sorted.map(([k,v])=>bar(k,v,s.expenses)).join(''):empty('Add an expense to see its breakdown.');let months=Array.from({length:6},(_,i)=>prior(month,5-i)),vals=months.map(m=>summarize(byMonth(m)).expenses),max=Math.max(1,...vals);$('trend').innerHTML=months.map((m,i)=>`<div title="${m}: ${money(vals[i])}"><b>${vals[i]?money(vals[i]):'₹0'}</b><i style="height:${vals[i]/max*88}px"></i>${m.slice(5)}/${m.slice(2,4)}</div>`).join('');$('progress').innerHTML=planKeys.map(k=>{let v=s[k],cap=p[k];return cap==null?row(keys[k],v):`<div class="row"><span>${keys[k]}</span><b class="${k!=='income'&&v>cap?'bad':''}">${money(v)} / ${money(cap)}</b></div><div class="bar"><i style="width:${cap?Math.min(100,v/cap*100):v?100:0}%;background:${k!=='income'&&v>cap?'#f49b99':'#7ee3c3'}"></i></div>`}).join('');for(const k of ['recurring','family']){$(k).innerHTML=row('Monthly total',s[k],k==='family'?'gold':'')+(a.filter(t=>t.type===k).map(t=>row(t.note||t.category,t.amount)).join('')||empty())}renderHistory();let allocated=planKeys.slice(1).reduce((n,k)=>n+(p[k]||0),0);$('planresult').innerHTML=row('Total planned allocations',allocated)+row('Planned unallocated income',(p.income||0)-allocated,(p.income||0)>=allocated?'good':'bad')+row('Actual net cash movement',s.net,s.net>=0?'good':'bad');let all=data.transactions,net=total(all,'invest')-total(all,'withdraw');$('investmentmetrics').innerHTML=metric('Invested this month',s.invest,'good')+metric('Withdrawn this month',s.withdraw)+metric('Net contributed overall',net,'gold');$('investmenttable').innerHTML='<table><thead><tr><th>Type</th><th>Month invested</th><th>Month withdrawn</th><th>Overall net</th></tr></thead><tbody>'+[...new Set([...cats.invest,...all.filter(t=>['invest','withdraw'].includes(t.type)).map(t=>t.category)])].map(c=>{let m=a.filter(t=>t.category===c),l=all.filter(t=>t.category===c);return `<tr><td>${esc(c)}</td><td>${money(total(m,'invest'))}</td><td>${money(total(m,'withdraw'))}</td><td>${money(total(l,'invest')-total(l,'withdraw'))}</td></tr>`}).join('')+'</tbody></table>';renderLending(s);storageLabel()}
function renderHistory(){let a=byMonth(month).filter(t=>!$('filter').value||t.type===$('filter').value).sort((a,b)=>b.date.localeCompare(a.date));$('history').innerHTML=a.length?'<table><thead><tr><th>Date</th><th>Type / category</th><th>Note / borrower</th><th>Amount</th><th>Actions</th></tr></thead><tbody>'+a.map(t=>`<tr><td>${t.date}</td><td class="${t.type==='recurring'?'tag':''}">${keys[t.type]}<br><small>${esc(t.category)}</small></td><td>${esc([t.person,t.note].filter(Boolean).join(' · '))}</td><td class="${['income','repay','withdraw'].includes(t.type)?'good':''}">${['income','repay','withdraw'].includes(t.type)?'+':'−'}${money(t.amount)}</td><td><button class="mini" data-edit="${esc(t.id)}">Edit</button> <button class="mini" data-delete="${esc(t.id)}">Delete</button></td></tr>`).join('')+'</tbody></table>':empty('No transactions for this filter.')}function loadPlan(){$('openingbalance').value=data.openingBalances[month]??'';let p=data.plans[month]||{};$('budgetfields').innerHTML=planKeys.map(k=>`<label>${keys[k]} target (₹)<input type="number" min="0" max="100000000000" step="0.01" id="plan_${k}" value="${esc(p[k]??'')}" placeholder="Not set"></label>`).join('')}
function download(name,content,type){try{let url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);msg('Export requested. If downloads are blocked, use backup text.')}catch(e){$('backuptext').value=JSON.stringify(data,null,2);msg('Download unavailable. Copy the backup text instead.')}}function stage(raw){try{const backup = validate(JSON.parse(raw));
    const balances = Object.hasOwn(backup, 'openingBalances') ? backup.openingBalances : {};
    if (!balances || typeof balances !== 'object' || Array.isArray(balances))
      throw Error('Invalid opening balances');
    for (const [m, amount] of Object.entries(balances)) {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m) || !Number.isFinite(amount) ||
          Math.abs(amount) > 1e11 || Number(amount.toFixed(2)) !== amount)
        throw Error('Invalid opening balance in backup');
    }
    staged = {...backup, openingBalances: balances};$('confirmrestore').hidden=false;msg('Backup validated. Confirm before replacing your data.')}catch(e){staged=null;$('confirmrestore').hidden=true;msg('Restore failed: '+e.message)}}
try{document.body.classList.toggle('light',localStorage.getItem('moneyflow-theme')==='light')}catch(e){}$('theme').onclick=()=>{document.body.classList.toggle('light');try{localStorage.setItem('moneyflow-theme',document.body.classList.contains('light')?'light':'dark')}catch(e){}};types();$('month').value=month;loadPlan();reset();render();$('month').onchange=()=>{if(!$('month').value)return;month=$('month').value;loadPlan();reset();render();msg('')};$('nav').onclick=e=>{if(e.target.dataset.tab)tab(e.target.dataset.tab)};$('quick').onclick=()=>{reset();tab('ledger')};$('type').onchange=options;$('cancel').onclick=reset;$('filter').onchange=renderHistory;$('loantable').onclick = e => {
  const key = e.target.dataset.repay;
  if (!key) return;
  const borrower = borrowerTotals().get(key);
  if (!borrower || borrower.lend <= borrower.repay) return;
  $('repaymentform').reset();
  $('lendingborrower').value = borrower.name;
  $('repaymentdate').value = today();
  $('repaymentamount').placeholder = money((borrower.lend - borrower.repay) / 100) + ' outstanding';
  $('repaymentform').hidden = false;
  $('repaymentamount').focus();
};
$('cancelrepayment').onclick = () => { $('repaymentform').hidden = true; };
$('repaymentform').onsubmit = async e => {
  e.preventDefault();
  const person = $('lendingborrower').value;
  const borrower = borrowerTotals().get(personKey(person));
  if (!borrower || borrower.lend <= borrower.repay) {
    $('repaymentform').hidden = true;
    msg('This borrower has no outstanding balance.');
    return;
  }
  const transaction = {
    id: uid(), date: $('repaymentdate').value, amount: $('repaymentamount').valueAsNumber,
    type: 'repay', category: 'Personal loan', person, note: $('repaymentnote').value.trim()
  };
  if (await saveTransaction(transaction, false)) $('repaymentform').hidden = true;
};
$('entry').onsubmit=async e=>{e.preventDefault();let t={id:editing||uid(),date:$('date').value,amount:Math.round(Number($('amount').value)*100)/100,type:$('type').value,category:$('category').value,person:$('type').value==='repay'
  ? $('repayperson').selectedOptions[0]?.value && $('repayperson').selectedOptions[0].text
  : $('type').value==='lend' ? $('person').value.trim() : '',note:$('note').value.trim()};await saveTransaction(t, Boolean(editing));};
async function saveTransaction(transaction, replace) {
  try {
    validate({transactions: [transaction], plans: {}});
  } catch (error) {
    msg(error.message);
    return false;
  }
  data.transactions = replace
    ? data.transactions.map(existing => existing.id === transaction.id ? transaction : existing)
    : [...data.transactions, transaction];
  if (!await persist()) return false;
  month = transaction.date.slice(0, 7);
  $('month').value = month;
  loadPlan();
  reset();
  render();
  msg(transaction.type === 'repay' ? 'Repayment saved.' : 'Transaction saved.');
  return true;
}
$('history').onclick=async e=>{let id=e.target.dataset.edit,del=e.target.dataset.delete;if(id)edit(id);if(del){if(e.target.textContent!=='Confirm delete'){e.target.textContent='Confirm delete';return}data.transactions=data.transactions.filter(t=>t.id!==del);if(editing===del)reset();if(!await persist())return;render();msg('Transaction deleted.')}};$('balanceform').onsubmit = async e => {
  e.preventDefault();
  const field = $('openingbalance');
  if (field.value === '') delete data.openingBalances[month];
  else data.openingBalances[month] = field.valueAsNumber;
  if (!await persist()) return;
  renderBalance(byMonth(month));
  msg(field.value === '' ? 'Opening balance cleared.' : 'Opening balance saved.');
};
$('budgetform').onsubmit=async e=>{e.preventDefault();let p={};for(const k of planKeys){let v=$('plan_'+k).value;if(v!=='')p[k]=Number(v)}data.plans[month]=p;if(!await persist())return;render();msg('Monthly budget saved.')};$('copyplan').onclick=()=>{let p=data.plans[prior(month)];if(!p){msg('No budget for the previous month.');return}for(const k of planKeys)$('plan_'+k).value=p[k]??'';msg('Previous plan copied into fields. Save to apply.')};$('exportjson').onclick=()=>download('moneyflow-backup.json',JSON.stringify(data,null,2),'application/json');$('showjson').onclick=()=>{$('backuptext').value=JSON.stringify(data,null,2);$('backuptext').focus();$('backuptext').select()};$('exportcsv').onclick=()=>{let csv=v=>'"'+String(v??'').replace(/^[=+@\-]/,"'$&").replace(/"/g,'""')+'"';let rows=[['Date','Type','Category','Amount INR','Borrower','Note'],...data.transactions.map(t=>[t.date,keys[t.type],t.category,t.amount,t.person,t.note])];download('moneyflow-transactions.csv','\uFEFF'+rows.map(r=>r.map(csv).join(',')).join('\r\n'),'text/csv;charset=utf-8')};$('restore').onclick=()=>stage($('backuptext').value);$('file').onchange=async()=>{let f=$('file').files[0];if(f){$('backuptext').value=await f.text();stage($('backuptext').value)}};$('confirm').onclick=async()=>{if(staged){data=staged;staged=null;if(!await persist())return;loadPlan();reset();render();$('confirmrestore').hidden=true;msg('Backup restored.')}};$('reject').onclick=()=>{staged=null;$('confirmrestore').hidden=true;msg('Restore cancelled.')};
})();
