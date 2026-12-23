// One immutable original per attachment. The different documents resolve the same sales-order references.
let draftPhotos=[],readJobs=0,includePhotos=true
const pictures=x=>x.photos||[]
function urlFor(a){return a.id?'/photos/'+encodeURIComponent(a.id):/^data:image\/(jpeg|png|webp);base64,/.test(a.src)?a.src:''}
function gallery(arr,editing=false){
 if(!arr.length)return '<small>尚未附图</small>'
 return '<div class="photos">'+arr.map((a,i)=>`<div><button type="button" onclick="inspectPhoto(${i},${editing})"><img src="${h(urlFor(a))}" alt="${h(a.name)}"><span>${h(a.name)}<small>查看原图</small></span></button>${editing?btn('','removePhoto('+i+')','X','plain','aria-label="移除附图"'):''}</div>`).join('')+'</div>'
}
function photoStrip(x){return '<div class="photoStrip"><b>原始附图</b>'+gallery(pictures(x))+'</div>'}
function photoInput(arr){
 draftPhotos=copyObj(arr)
 return '<div class="attach"><div class="bar"><b>原始附图</b><label class="upload">'+ic('Upload',16)+'选择图片<input type="file" id="images" multiple accept="image/jpeg,image/png,image/webp" onchange="addPhotos(this)"></label></div><div id="photos">'+gallery(draftPhotos,true)+'</div><small>JPG、PNG 或 WebP。原图同步显示在三种订单，单张 8 MB，每单最多 12 张，共 24 MB。</small></div>'
}
function removePhoto(i){draftPhotos.splice(i,1);$('#photos').innerHTML=gallery(draftPhotos,true)}
async function addPhotos(el){
 let arr=draftPhotos,files=[...el.files];readJobs++
 try{for(let file of files){
 if(!/image\/(jpeg|png|webp)$/.test(file.type)||file.size>8388608)throw Error('请选择 8 MB 内的 JPG、PNG 或 WebP 图片')
 let src=await new Promise((ok,no)=>{let fr=new FileReader();fr.onload=()=>ok(fr.result);fr.onerror=no;fr.readAsDataURL(file)})
 let check=new Image();check.src=src;await check.decode()
 if(!el.isConnected)return
 if(arr.some(a=>urlFor(a)===src)){tip('已附相同原图');continue}
 if([...arr,{src}].reduce((n,a)=>n+(a.src?.length||0),0)>33555000||arr.length>=12)throw Error('本单图片超过容量或数量限制，请移除后重试')
 arr.push({name:file.name,src});$('#photos').innerHTML=gallery(arr,true)
 }}catch(e){tip(e.message||'原图无法读取')}finally{readJobs--;el.value=''}
}
function inspectPhoto(i,edit){
 let a=(edit?draftPhotos:pictures(cur()))[i],src=urlFor(a),d=document.createElement('dialog')
 d.className='lightbox'
 d.innerHTML=`<div class="bar"><b>${h(a.name)}</b><div class="flex"><a download="${h(a.name)}" href="${h(src)}">下载原图</a>${btn('关闭','this.closest("dialog").close()','X')}</div></div><figure><img src="${h(src)}" alt="${h(a.name)}" onclick="this.classList.toggle('zoom')"></figure>`
 document.body.append(d);d.onclose=()=>d.remove();d.showModal()
}
function attachedSheets(x,t,number){
 if(!includePhotos)return ''
 return pictures(x).map((a,i)=>`<article class="sheet attached"><div class="stamp"><h2>${titles[t]}　原始附图 ${i+1}</h2>${h(number)}</div><img src="${h(urlFor(a))}" alt="${h(a.name)}"><div class="paperfoot"><span>${h(a.name)}</span>来源　${id(x)}</div></article>`).join('')
}
function printWithCheck(){
 let images=all('#paper img')
 if(images.some(el=>!el.complete||!el.naturalWidth))return tip('请等待原图加载完成后再打印')
 window.print()
}
