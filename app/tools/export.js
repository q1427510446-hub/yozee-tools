"use strict";
const byId = id => document.getElementById(id);
const ratios = [["1:1", 1200, 1200],["3:4",1200,1600],["4:5",1200,1500]];
const examples = [
  { name: "海岸香氛.jpg", src: "/showcase/velora-2.jpg" },
  { name: "磨砂保温杯.jpg", src: "/showcase/tumbler-2.jpg" },
  { name: "琥珀香氛.jpg", src: "/showcase/velora-1.jpg" },
];
let items = [], demo = false, current = 0, crop = false, busy = false;
const selected = () => ratios.filter((row,i)=> byId("r"+i).checked);
const say = (text,kind="") => {
  byId("status").className="status "+kind;
  byId("status").textContent=text;
};
function initOptions(){
  for(const [i,[name,w,h]] of ratios.entries()){
    const label=document.createElement("label");
    label.className="option";
    label.innerHTML='<span class="shape"><i class="proportion-'+i+'"></i></span><span><strong>'+name+'</strong><small>'+w+' × '+h+'</small></span><input id="r'+i+'" type="checkbox" aria-label="'+name+'" checked>';
    byId("options").append(label);
    label.querySelector("input").onchange=render;
  }
}
function renderImage(item,[ratio,w,h],factor=1){
  const canvas=document.createElement("canvas");
  canvas.width=w*factor;
  canvas.height=h*factor;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="white";
  ctx.fillRect(0,0,canvas.width,canvas.height);
  const scale=(crop ? Math.max : Math.min)(canvas.width/item.img.naturalWidth,canvas.height/item.img.naturalHeight);
  const dw=item.img.naturalWidth*scale, dh=item.img.naturalHeight*scale;
  ctx.imageSmoothingQuality="high";
  ctx.drawImage(item.img,(canvas.width-dw)/2,(canvas.height-dh)/2,dw,dh);
  return canvas;
}
function thumbButton(entry,i){
  const el=document.createElement("div");
  el.className="thumb"+(i===current ? " active" : "");
  const button=document.createElement("button");
  button.setAttribute("aria-label","查看 "+entry.name);
  button.setAttribute("aria-pressed",String(i===current));
  button.append(entry.img);
  button.onclick=()=>{current=i;render();};
  const close=document.createElement("button");
  close.textContent="×";
  close.className="close";
  close.setAttribute("aria-label","移除 "+entry.name);
  close.onclick=()=>{
    release(items.splice(i,1));
    if(i<current) current--;
    current=Math.max(0,Math.min(items.length-1,current));
    render();
  };
  el.append(button,close);
  return el;
}
function render(){
  const thumbs=byId("thumbs"), pos=thumbs.scrollLeft;
  thumbs.replaceChildren(...items.map(thumbButton));
  if(items.length<3){
    const add=document.createElement("button");
    add.className="add";
    add.innerHTML="<b>+</b>"+(demo?"换图":"添加");
    add.onclick=()=>byId("file").click();
    thumbs.append(add);
  }
  thumbs.scrollLeft=pos;
  const source=items[current], opts=selected();
  const count=items.length*opts.length;
  byId("count").textContent=items.length+" / 3";
  byId("summary").textContent=items.length+" 张 × "+opts.length+" 种比例";
  byId("sourceTitle").textContent=source ? source.name : "等待选择图片";
  byId("sourceSize").textContent=source ? source.img.naturalWidth+" × "+source.img.naturalHeight+" px" : "支持 JPG / PNG / WebP";
  byId("save").disabled=!count;
  byId("buttonText").textContent=count?"下载 "+count+" 张图片 · ZIP":"打包下载 ZIP";
  byId("clear").disabled=!source;
  byId("open").disabled=items.length===3 && !demo;
  byId("hint").textContent=crop?"画面居中放大铺满。边缘文字或商品可能被裁掉。":"保留原图全部内容，空白部分和透明区域填充为白色。";
  const stage=byId("stage");
  stage.replaceChildren();
  if(!source||!opts.length){
    const blank=document.createElement("div");
    blank.className="blank";
    blank.innerHTML=source?"<b>请选择至少一种比例</b>":"<b>拖入图片或点击选择图片</b>每批最多处理 3 张";
    stage.append(blank);
  } else for(const row of opts){
    const [name,w,h]=row;
    const cell=document.createElement("button");
    cell.className="frame";
    cell.style.width=opts.length===1?"92%":opts.length===2?"44%":"";
    cell.setAttribute("aria-label","放大查看 "+name);
    cell.innerHTML='<div class="display"><img alt="'+name+' 预览"></div><strong>'+name+'</strong><span>'+w+' × '+h+'</span>';
    cell.querySelector("img").src=renderImage(source,row,0.5).toDataURL("image/jpeg",0.92);
    cell.onclick=()=>{
      byId("large").src=renderImage(source,row).toDataURL("image/jpeg",0.94);
      byId("viewTitle").textContent=name+"　"+w+" × "+h;
      byId("viewer").showModal();
    };
    stage.append(cell);
  }
  say(!source?"也可以先载入示例，试试三种导出比例。":demo?"正在查看 AI 示例图。选择自己的图片将替换示例，点击预览图可放大。":"点击图片可放大预览。导出使用同一组设置，原图不会改变。");
}
function release(rows){
  for(const row of rows) if(row.url) URL.revokeObjectURL(row.url);
}
function setBusy(val){
  busy=val;
  document.querySelector("main").inert=val;
}
async function addFiles(rows, isDemo=false){
  if(busy||!rows.length) return;
  const replace=isDemo||demo;
  const next=[],errors=[],tooMany=rows.length+(replace?0:items.length)>3;
  if(tooMany){say("每批最多 3 张。请减少选图数量或先清空当前图片。","error");return;}
  setBusy(true);
  say("正在读取图片…");
  try{
    for(const file of rows){
      if(!isDemo && !["image/jpeg","image/png","image/webp"].includes(file.type)){errors.push(file.name);continue;}
      const url=isDemo?null:URL.createObjectURL(file);
      const img=new Image();
      img.src=url||file.src;
      img.alt=file.name;
      try{await img.decode();}
      catch{if(url)URL.revokeObjectURL(url);errors.push(file.name);continue;}
      next.push({name:file.name,img,url});
    }
    if(next.length){
      if(replace){release(items);items=[];}
      demo=isDemo;current=items.length;
      items.push(...next);
    }
    render();
    if(errors.length) say("未加入 "+errors.length+" 张无法读取的图片。请使用 JPG、PNG 或 WebP。","error");
  } finally {setBusy(false);}
}
const crcTable=Uint32Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++) n=n&1 ? 0xedb88320^(n>>>1) : n>>>1;
  return n>>>0;
});
function crc32(bytes){
  let n=0xffffffff;
  for(const x of bytes) n=(n>>>8)^crcTable[(n^x)&255];
  return (n^0xffffffff)>>>0;
}
function le16(n){return [n&255,(n>>>8)&255];}
function le32(n){return [...le16(n),...le16(n>>>16)];}
function pack(files){
  const now=new Date(),time=(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1);
  const date=((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate();
  const content=[],index=[];
  let offset=0,size=0;
  for(const {name,bytes} of files){
    const filename=new TextEncoder().encode(name);
    const fields=[...le16(20),...le16(2048),...le16(0),...le16(time),...le16(date),...le32(crc32(bytes)),...le32(bytes.length),...le32(bytes.length),...le16(filename.length),...le16(0)];
    const header=new Uint8Array([...le32(0x04034b50),...fields,...filename]);
    const record=new Uint8Array([...le32(0x02014b50),...le16(20),...fields,...le16(0),...le16(0),...le16(0),...le32(0),...le32(offset),...filename]);
    content.push(header,bytes);
    index.push(record);
    offset+=header.length+bytes.length;
    size+=record.length;
  }
  const end=new Uint8Array([...le32(0x06054b50),...le16(0),...le16(0),...le16(files.length),...le16(files.length),...le32(size),...le32(offset),...le16(0)]);
  return new Blob([...content,...index,end],{type:"application/zip"});
}
async function exportAll(){
  const options=selected(), total=options.length*items.length;
  if(!total||busy)return;
  setBusy(true);
  try{
    const files=[];
    for(const [i,item] of items.entries()){
      const base=item.name.replace(/\.[a-z0-9]+$/i,"").replace(/[\\/:*?"<>|]/g,"-").slice(0,65);
      for(const row of options){
        say("正在导出 "+(files.length+1)+" / "+total+" …");
        const canvas=renderImage(item,row);
        const jpg=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.94));
        canvas.width=canvas.height=0;
        if(!jpg)throw Error("导出失败");
        const name=row[0].replace(":","x")+"/"+String(i+1).padStart(2,"0")+"-"+base+".jpg";
        files.push({name,bytes:new Uint8Array(await jpg.arrayBuffer())});
      }
    }
    const a=document.createElement("a");
    a.download="YoZee-free-"+total+"-images.zip";
    a.href=URL.createObjectURL(pack(files));
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    say("已打包 "+total+" 张 JPG，按比例分文件夹保存。请查看浏览器下载记录。","good");
    track("tool_export_done",{images:total});
  }catch{say("导出失败，请减少图片数量后重试。","error");}
  finally{setBusy(false);}
}
initOptions();
byId("open").onclick=()=>byId("file").click();
byId("file").onchange=e=>{const files=[...e.target.files];e.target.value="";addFiles(files);};
byId("close").onclick=()=>byId("viewer").close();
byId("pad").onclick=()=>setCrop(false);
byId("crop").onclick=()=>setCrop(true);
function setCrop(val){
  crop=val;
  byId("pad").setAttribute("aria-pressed",String(!crop));
  byId("crop").setAttribute("aria-pressed",String(crop));
  render();
}
byId("restore").onclick=()=>addFiles(examples,true);
byId("clear").onclick=()=>{release(items);items=[];current=0;demo=false;render();};
byId("all").onclick=()=>{document.querySelectorAll(".option input").forEach(e=>e.checked=true);render();};
byId("save").onclick=exportAll;
document.addEventListener("dragover",e=>{e.preventDefault();if(!busy)byId("board").classList.add("drag");});
document.addEventListener("dragleave",e=>{if(!e.relatedTarget)byId("board").classList.remove("drag");});
document.addEventListener("drop",e=>{e.preventDefault();byId("board").classList.remove("drag");addFiles([...e.dataTransfer.files]);});
addFiles(examples,true);
function track(name,meta={}){fetch("/api/events",{method:"POST",headers:{"Content-Type":"application/json"},keepalive:true,body:JSON.stringify({name,meta,path:location.pathname})}).catch(()=>{});}
track("tool_export_view");
