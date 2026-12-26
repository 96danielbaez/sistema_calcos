document.addEventListener("DOMContentLoaded",()=>{
 const modal=document.getElementById("new-order-modal"),form=document.getElementById("new-order-quick-form");if(!modal||!form)return;
 const q=s=>form.querySelector(s),name=q('[name="nombre"]'),contactList=q("#quick-order-contact-list"),addContact=q("#quick-order-contact-add"),pkg=q("#quick-order-package"),clear=q("#quick-order-package-clear"),desc=q("#quick-order-description"),descField=q("#quick-order-description-field"),price=q("#quick-order-price"),payment=q("#quick-order-payment"),deposit=q("#quick-order-deposit"),depositField=q("#quick-order-deposit-field");
 const steps=[...form.querySelectorAll("[data-step]")],indicators=[...form.querySelectorAll("[data-step-indicator]")],back=q("#new-order-step-back"),next=q("#new-order-step-next"),save=q("#new-order-submit"),caption=q("#new-order-step-caption");let current=1,focus=null;
 const titles={1:"Datos del cliente",2:"Contenido del pedido",3:"Precio y entrega"};
 const contactMeta={whatsapp:{placeholder:"11 1234-5678",type:"tel"},instagram:{placeholder:"@usuario",type:"text"},correo:{placeholder:"nombre@correo.com",type:"email"},otro:{placeholder:"Teléfono, usuario o referencia",type:"text"}};
 function syncContact(){
   const values={whatsapp:"",instagram:"",correo:"",otroContacto:""};
   contactList.querySelectorAll("[data-contact-row]").forEach(row=>{const kind=row.querySelector("[data-contact-type]").value,value=row.querySelector("[data-contact-value]").value.trim();if(value)values[kind==="otro"?"otroContacto":kind]=value;});
   q("#quick-order-whatsapp").value=values.whatsapp;q("#quick-order-instagram").value=values.instagram;q("#quick-order-email").value=values.correo;q("#quick-order-other-contact").value=values.otroContacto;
   const used=[...contactList.querySelectorAll("[data-contact-type]")].map(el=>el.value);
   contactList.querySelectorAll("[data-contact-type]").forEach(select=>[...select.options].forEach(option=>{option.disabled=option.value!==select.value&&used.includes(option.value);}));
   addContact.disabled=used.length>=4;
 }
 function configureContactRow(row){
   const select=row.querySelector("[data-contact-type]"),input=row.querySelector("[data-contact-value]");
   const update=()=>{const meta=contactMeta[select.value];input.type=meta.type;input.placeholder=meta.placeholder;input.setAttribute("aria-label",({whatsapp:"Número de WhatsApp",instagram:"Usuario de Instagram",correo:"Correo electrónico",otro:"Otro dato de contacto"})[select.value]);syncContact();};
   select.addEventListener("change",update);input.addEventListener("input",syncContact);row.querySelector("[data-remove-contact]").addEventListener("click",()=>{row.remove();syncContact();});
   update();
 }
 function addContactRow(){
   const used=[...contactList.querySelectorAll("[data-contact-type]")].map(el=>el.value),available=["whatsapp","instagram","correo","otro"].find(value=>!used.includes(value));
   if(!available){addContact.disabled=true;return;}
   const row=document.createElement("div");row.className="quick-order-contact-row";row.dataset.contactRow="";
   row.innerHTML='<select aria-label="Tipo de contacto" data-contact-type><option value="whatsapp">WhatsApp</option><option value="instagram">Instagram</option><option value="correo">Correo electrónico</option><option value="otro">Otro</option></select><input type="text" maxlength="254" data-contact-value aria-label="Dato de contacto"><button type="button" class="quick-order-contact-remove" data-remove-contact aria-label="Eliminar contacto" title="Eliminar contacto">×</button>';
   row.querySelector("[data-contact-type]").value=available;contactList.appendChild(row);configureContactRow(row);syncContact();
 }
 function syncPackage(){const selected=!!pkg.value,opt=pkg.selectedOptions[0];clear.hidden=!selected;descField.hidden=false;desc.required=false;desc.disabled=false;if(selected){price.value=opt.dataset.price||"";}else if(price.dataset.package==="true")price.value="";price.dataset.package=selected?"true":"false";}
 function syncDeposit(){const s=payment.value==="Seña";depositField.hidden=!s;deposit.disabled=!s;deposit.required=s;if(payment.value==="No abonado")deposit.value="0";else if(payment.value==="Abonado")deposit.value=price.value;else deposit.value="";}
 function show(n){current=n;steps.forEach(x=>x.hidden=Number(x.dataset.step)!==n);indicators.forEach(x=>{let v=Number(x.dataset.stepIndicator);x.classList.toggle("is-active",v===n);x.classList.toggle("is-complete",v<n)});back.hidden=n===1;next.hidden=n===3;save.hidden=n!==3;caption.textContent="Paso "+n+" de 3 · "+titles[n];modal.querySelector(".new-order-dialog").scrollTop=0;steps[n-1].querySelector("input:not([type=hidden]):not([disabled]),select:not([disabled]),textarea:not([disabled])")?.focus({preventScroll:true});}
 function valid(){syncContact();let section=steps[current-1];if(current===2){let bad=[...section.querySelectorAll("[data-vinyl-row]")].find(r=>!r.querySelector("[data-vinyl-material]").value||!r.querySelector("[data-vinyl-color]").value);if(bad){let m=bad.querySelector("[data-vinyl-material]");m.setCustomValidity("Completá vinilo y color, o eliminá la fila.");m.reportValidity();m.addEventListener("change",()=>m.setCustomValidity(""),{once:true});return false;}}
 for(const el of [...section.querySelectorAll("input,select,textarea")].filter(x=>!x.disabled&&x.type!=="hidden"&&x.offsetParent!==null)){if(!el.checkValidity()){el.reportValidity();return false;}}return true;}
 function open(){focus=document.activeElement;modal.hidden=false;document.body.classList.add("new-order-modal-open");show(1);requestAnimationFrame(()=>name.focus());}function close(){modal.hidden=true;document.body.classList.remove("new-order-modal-open");focus?.focus?.();}
 document.querySelectorAll("[data-open-new-order]").forEach(b=>b.addEventListener("click",open));modal.querySelectorAll("[data-close-new-order]").forEach(b=>b.addEventListener("click",close));document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!modal.hidden)close()});
 next.addEventListener("click",()=>{if(valid())show(Math.min(3,current+1))});back.addEventListener("click",()=>show(Math.max(1,current-1)));contactList.querySelectorAll("[data-contact-row]").forEach(configureContactRow);addContact.addEventListener("click",addContactRow);pkg.addEventListener("change",syncPackage);clear.addEventListener("click",()=>{pkg.value="";syncPackage()});price.addEventListener("input",()=>{if(pkg.value){const entered=price.value;pkg.value="";syncPackage();price.value=entered;}if(payment.value==="Abonado")deposit.value=price.value});payment.addEventListener("change",syncDeposit);
 form.addEventListener("submit",e=>{syncContact();if(current!==3||!valid()){e.preventDefault();return;}let total=Number(price.value),paid=payment.value==="Abonado"?total:payment.value==="No abonado"?0:Number(deposit.value);if(payment.value==="Seña"&&(!(paid>0)||paid>=total)){e.preventDefault();deposit.setCustomValidity("La seña debe ser mayor a cero y menor que el precio total.");deposit.reportValidity();deposit.addEventListener("input",()=>deposit.setCustomValidity(""),{once:true});return;}save.disabled=true;save.textContent="Guardando...";});
 syncContact();syncPackage();syncDeposit();show(1);
  

});