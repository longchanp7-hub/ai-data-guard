'use strict';

const DEMO_ROWS = [
  ['架空顧客A', '000-0000-0001', '¥98,500', '¥12,000'],
  ['架空顧客B', '000-0000-0002', '¥64,200', '¥0'],
  ['架空顧客C', '000-0000-0003', '¥121,800', '¥18,500']
];
const STAGES = ['scan', 'mask', 'prompt'];
const HELP = [
  '「確認する」からお試しください。',
  '顧客名・電話番号・売上・未収の4項目を確認しました。次は「伏せる」です。',
  '名前をIDに置き換え、電話番号と金額はすべて隠しました。次は「相談文を作る」です。',
  '実際の名前や金額を含まない下書きができました。表の下で確認できます。'
];
const DRAFT = '顧客一覧には顧客ID・売上・未収の列があります。実際の値は共有せず、未収の合計を求めるExcel関数を例で教えてください。';
const byId = id => document.getElementById(id);
const buttons = [...document.querySelectorAll('[data-action]')];
let stage = 0;

function renderRows(){
  const body = byId('demoTable');
  body.replaceChildren();
  DEMO_ROWS.forEach((row,index)=>{
    const tr=document.createElement('tr');
    const values=stage>=2?['顧客-'+String(index+1).padStart(3,'0'),'非表示','非表示','非表示']:row;
    values.forEach(value=>{
      const cell=document.createElement('td');
      cell.textContent=value;
      if(stage===1)cell.classList.add('flagged');
      if(stage>=2)cell.classList.add('masked');
      tr.append(cell);
    });
    body.append(tr);
  });
}
function render(){
  renderRows();
  byId('stepStatus').textContent=HELP[stage];
  byId('tableCaption').textContent=stage>=2?'伏せた表（すべて架空）':'元の表（すべて架空）';
  byId('resetDemo').disabled=stage===0;
  byId('draftBox').hidden=stage!==3;
  byId('draftText').textContent=stage===3?DRAFT:'';
  buttons.forEach(button=>{
    const step=STAGES.indexOf(button.dataset.action)+1;
    button.disabled=step>stage+1;
    button.setAttribute('aria-pressed',String(step===stage));
    button.classList.toggle('next-step',step===stage+1);
  });
}
buttons.forEach(button=>button.addEventListener('click',()=>{
  const next=STAGES.indexOf(button.dataset.action)+1;
  if(next<1||next>stage+1)return;
  stage=next;
  render();
}));
byId('resetDemo').addEventListener('click',()=>{
  stage=0;
  render();
  buttons[0]?.focus();
});
render();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
