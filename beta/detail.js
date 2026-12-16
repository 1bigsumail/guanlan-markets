(()=>{
const modal=$('detail'),host=$('canvas'),red='#ff7278',green='#3dd4a0',palette=['#ffcf70','#8bc9ff','#ed93ed','#68d9bc']
const intraday=()=>period==='time'||period==='five'
let selection=[],k,period='time',adjusted=true,showMA=true,showMACD=true,chart,serial=0,bars=[],lib,lastScroll=0

function ensureLib(){
 if(!lib)lib=new Promise((resolve,reject)=>{
 const s=document.createElement('script');s.src='charts.js'
 s.onload=()=>resolve(window.LightweightCharts);s.onerror=()=>{lib=null;reject(Error())}
 document.head.append(s)
 })
 return lib
}
const fix=(v,n=2)=>Number.isFinite(v)?v.toFixed(n):'—'
const lots=v=>v>=1e4?fix(v/1e4,1)+'万':fix(v,0)
const precision=()=>/^[15]/.test(k[2])?3:2
function header(){
 let v=data.q?.[k]
 $('stockName').textContent=v?.[0]||k.slice(2)
 $('counter').textContent=k.slice(2)+' · '+(selection.indexOf(k)+1)+' / '+selection.length
 if(!v){$('snapshot').textContent='最新报价暂缺';return}
 const items=[['今开',v[9]],['最高',v[8]],['最低',v[7]],['昨收',v[6]],['换手',v[10]?v[10]+'%':'—'],['成交',num(v[3])+'亿']]
 $('snapshot').innerHTML='<div class="latest"><strong class="'+(v[2]>0?'pos':v[2]<0?'neg':'')+'">'+esc(v[1])+'</strong>'+signed(v[2])+'<small>现价 · '+date(v[5]).slice(5)+' '+tm(v[5].slice(8))+'</small></div><div id="numbers">'+items.map(([a,b])=>'<span><small>'+a+'</small>'+esc(b||'—')+'</span>').join('')+'</div>'
}
function parse(payload,mode,adj){
 const result=[]
 if(mode==='time'||mode==='five'){
  for(const d of payload.data.slice(0,mode==='time'?1:5).reverse()){
   let previous=0
   const quote=data.q?.[k]
   const prior=+d.prec>0?+d.prec:quote?.[5]?.startsWith(d.date)?quote[6]:0
   if(mode==='time'&&!(prior>0))throw Error()
   for(const line of d.data){
    const [t,p,vol]=line.split(' '),time=Date.parse(date(d.date)+'T'+tm(t)+':00Z')/1000
    if(t<'0930'||t>'1500'||!(+p>0)||!isFinite(time)||result.at(-1)?.time>=time)continue
    result.push({time,close:+p,prior,volume:Math.max(0,+vol-previous),label:date(d.date).slice(5)+' '+tm(t)})
    previous=+vol
   }
  }
 }else{
  const rows=payload[(adj?'qfq':'')+mode]
  if(!rows)throw Error()
  for(const [time,o,c,h,l,v] of rows){
   if(!/^\d{4}-\d\d-\d\d$/.test(time)||result.at(-1)?.time>=time||![o,c,h,l,v].every(n=>Number.isFinite(+n))||+l>Math.min(+c,+o)||+h<Math.max(+c,+o))continue
   result.push({time,label:time,open:+o,high:+h,low:+l,close:+c,volume:+v,prior:result.at(-1)?.close})
  }
 }
 if(!result.length)throw Error()
 let ema12=result[0].close,ema26=ema12,dea=0
 const sums={}
 result.forEach((b,i)=>{
  ema12+=(b.close-ema12)*2/13;ema26+=(b.close-ema26)*2/27
  b.dif=ema12-ema26;dea+=(b.dif-dea)*.2;b.dea=dea;b.macd=2*(b.dif-dea)
  for(const n of [5,10,20,60])for(const f of n>10?['close']:['close','volume']){
   const key=f+n;sums[key]=(sums[key]||0)+b[f]-(result[i-n]?.[f]||0)
   if(i>=n-1)b[key]=sums[key]/n
  }
 })
 return result
}
function inspect(b){
 const n=precision(),pct=b.prior>0?signed(100*(b.close/b.prior-1)):''
 const pieces=[b.label,...(intraday()?['价 '+fix(b.close,n)]:['开 '+fix(b.open,n),'高 '+fix(b.high,n),'低 '+fix(b.low,n),'收 '+fix(b.close,n)]),pct,'量 '+lots(b.volume)+'手']
 $('inspect').innerHTML=pieces.map(x=>'<span>'+x+'</span>').join('')
 const values=showMA&&!intraday()?[5,10,20,60].map((m,i)=>'<span style="color:'+palette[i]+'">MA'+m+' '+fix(b['close'+m],n)+'</span>'):[]
 if(!intraday())values.push('<span class="info">均量5 '+(b.volume5!=null?lots(b.volume5):'—')+'　10 '+(b.volume10!=null?lots(b.volume10):'—')+'</span>')
 if(showMACD&&!intraday())values.push('<span class="info">MACD '+fix(b.macd,3)+'　<i>DIF '+fix(b.dif,3)+'</i>　<b>DEA '+fix(b.dea,3)+'</b></span>')
 if(intraday())values.push((period==='five'?'价格 · 近 '+new Set(bars.map(b=>b.label.slice(0,5))).size+' 日':'涨跌幅 · 昨收为 0%')+'　下图为每分钟成交量')
 $('legend').innerHTML=values.join('')
}
function dispose(){if(chart){chart.remove();chart=null}}
function draw(view){
 dispose()
 const L=window.LightweightCharts,intra=intraday(),n=precision()
 const label=t=>typeof t==='string'?t:typeof t==='number'?new Date(t*1000).toISOString().slice(5,16).replace('T',' '):t.year+'-'+String(t.month).padStart(2,'0')+'-'+String(t.day).padStart(2,'0')
 const modeLabel=period==='day'?5:2
 const localChart=chart=L.createChart(host,{autoSize:true,layout:{background:{color:'#0e1723'},textColor:'#97adc5',fontSize:11,panes:{separatorColor:'#304053'}},localization:{locale:'zh-CN',timeFormatter:label},grid:{vertLines:{color:'#182638'},horzLines:{color:'#213042'}},crosshair:{mode:L.CrosshairMode.Normal},rightPriceScale:{borderVisible:false},timeScale:{minBarSpacing:.08,borderVisible:false,timeVisible:intra,secondsVisible:false,rightOffset:2,tickMarkFormatter:t=>intra?(period==='time'?label(t).slice(-5):label(t).slice(0,5)):label(t).slice(modeLabel,modeLabel+5)},handleScroll:{vertTouchDrag:false}})
 const opts={lastValueVisible:false,priceLineVisible:false,crosshairMarkerVisible:false},line=(key,color,pane,format)=>{let l=chart.addSeries(L.LineSeries,{...opts,color,lineWidth:1,priceFormat:format},pane);l.setData(bars.map(b=>b[key]==null?{time:b.time}:{time:b.time,value:b[key]}))}
 const price={type:'price',precision:n,minMove:10**-n},vol={type:'volume'},osc={type:'price',precision:3,minMove:.001}
 const percent=period==='time'
 const ratio={type:'custom',minMove:.01,formatter:v=>(v>=.005?'+':'')+(Math.abs(v)<.005?'0.00':v.toFixed(2))+'%'}
 const main=chart.addSeries(intra?L.AreaSeries:L.CandlestickSeries,{priceFormat:percent?ratio:price,...(intra?{lineColor:'#78c2ff',lineWidth:2,topColor:'#3196ff42',bottomColor:'#3196ff02'}:{upColor:red,downColor:green,wickUpColor:red,wickDownColor:green,borderVisible:false})})
 main.setData(intra?bars.map(b=>({time:b.time,value:percent?100*(b.close/b.prior-1):b.close})):bars)
 if(percent)main.createPriceLine({price:0,color:'#77889f',lineWidth:1,lineStyle:2,axisLabelVisible:true})
 if(!intra&&showMA)[5,10,20,60].forEach((m,i)=>line('close'+m,palette[i],0,price))
 const hist=(key,pane,fmt)=>chart.addSeries(L.HistogramSeries,{...opts,priceFormat:fmt},pane).setData(bars.map(b=>({time:b.time,value:b[key],color:(key==='macd'?b.macd>=0:b.close>=(b.open??b.prior))?red:green})))
 hist('volume',1,vol)
 if(!intra){line('volume5',palette[0],1,vol);line('volume10',palette[1],1,vol)}
 if(!intra&&showMACD){hist('macd',2,osc);line('dif',palette[0],2,osc);line('dea',palette[1],2,osc)}
 chart.panes().forEach((p,i)=>p.setStretchFactor(i?1:3))
 const scale=chart.timeScale()
 if(view)scale.setVisibleLogicalRange(view)
 else if(intra)scale.fitContent()
 else scale.setVisibleLogicalRange({from:Math.max(0,bars.length-(host.clientWidth<600?48:105)),to:bars.length+1})
 const byTime=new Map(bars.map(b=>[b.time,b]))
 chart.subscribeCrosshairMove(e=>{if(chart===localChart)inspect(byTime.get(e.time)||bars.at(-1))})
 inspect(bars.at(-1))
}
function controls(){
 for(const button of $('periods').querySelectorAll('[data-p]'))button.setAttribute('aria-pressed',button.dataset.p===period)
 $('adjust').textContent=adjusted?'前复权':'不复权'
 $('adjust').disabled=intraday()
 $('ma').hidden=$('macd').hidden=intraday()
 $('ma').setAttribute('aria-pressed',showMA);$('macd').setAttribute('aria-pressed',showMACD)
}
async function refresh(quiet=false){
 if(!modal.open||document.hidden)return
 let id=++serial,mode=period,adj=adjusted,code=k
 header();controls()
 if(!quiet){
 dispose();bars=[];$('inspect').textContent=$('legend').textContent=$('sync').textContent=''
 $('loading').textContent='正在加载行情…'
 }
 try{
 const url='https://web.ifzq.gtimg.cn/appstock/app/'+(intraday()?'day/query?code='+k:'fqkline/get?param='+k+','+mode+',,,600,'+(adj?'qfq':''))
 const request=async()=>{
 for(let n=0;n<2;n++){
  try{
   const alternate=url.replace('web.ifzq.gtimg.cn/','proxy.finance.qq.com/ifzqgtimg/')
   const x=await load((mode==='time'||mode==='five')?(n?alternate:url):(n?url:alternate))
   if(!x.data?.[code])throw Error()
   return x
  }catch(e){
   if(n||id!==serial)throw e
   await new Promise(resolve=>setTimeout(resolve,650))
   if(id!==serial)throw e
  }
 }
}
 const [x]=await Promise.all([request(),ensureLib()])
 if(id!==serial)return
 const next=parse(x.data[code],mode,adj),view=chart?.timeScale().getVisibleLogicalRange()
 bars=next;$('loading').textContent=''
 draw(view)
 $('sync').textContent='腾讯 · '+bars.at(-1).label
 }catch{
 if(id!==serial)return
 if(quiet&&bars.length&&chart){$('sync').textContent='上次 · '+bars.at(-1).label;return}
 dispose();$('loading').innerHTML='该周期数据暂不可用<button id="retry">重新加载</button>'
 $('retry').onclick=()=>refresh()
 }
}
function change(i){k=selection[(selection.indexOf(k)+i+selection.length)%selection.length];refresh()}
$('rows').addEventListener('click',e=>{
 const row=e.target.closest('tr[data-code]')
 if(!row||e.target.closest('.vol'))return
 selection=Array.from($('rows').rows,r=>r.dataset.code);k=row.dataset.code
 period='time';lastScroll=scrollY;modal.showModal();refresh()
})
$('prev').onclick=()=>change(-1);$('next').onclick=()=>change(1)
$('mobileBack').onclick=$('back').onclick=()=>modal.close()
modal.onclose=()=>{serial++;dispose();scrollTo(0,lastScroll)}
$('periods').onclick=e=>{let p=e.target.dataset.p;if(!p||period===p)return
 period=p;refresh()}
$('adjust').onclick=()=>{adjusted=!adjusted;refresh()}
function toggle(){controls();if(chart)draw(chart.timeScale().getVisibleLogicalRange())}
$('ma').onclick=()=>{showMA=!showMA;toggle()}
$('macd').onclick=()=>{showMACD=!showMACD;toggle()}
$('mobileReset').onclick=$('reset').onclick=()=>{if(chart)draw()}
setInterval(()=>{if(modal.open&&!document.hidden)header()},5000)
setInterval(()=>{if(chart)refresh(true)},60000)
document.addEventListener('visibilitychange',()=>{if(modal.open&&!document.hidden)refresh(!!chart)})
})()
