(() => {
 const pageEditModal=document.getElementById("edit-order-modal");
 const modal=document.getElementById("new-order-modal");
 const form=document.getElementById("new-order-quick-form");
 if(!modal||!form)return;
 const samePageInstances =
   window.__pedidosModalInitializedFor===pageEditModal &&
   window.__pedidosModalNewInitializedFor===modal &&
   window.__pedidosModalGlobalController &&
   !window.__pedidosModalGlobalController.signal.aborted;
 if(samePageInstances)return;
 // Reinstalar listeners cuando cambia cualquiera de los modales entre secciones.
 window.__pedidosModalGlobalController?.abort();
 const globalController = new AbortController();
 window.__pedidosModalGlobalController = globalController;
 window.__pedidosModalInitializedFor=pageEditModal;
 window.__pedidosModalNewInitializedFor=modal;
 const q=s=>form.querySelector(s),name=q('[name="nombre"]'),contactList=q("#quick-order-contact-list"),addContact=q("#quick-order-contact-add"),pkg=q("#quick-order-package"),clear=q("#quick-order-package-clear"),desc=q("#quick-order-description"),descField=q("#quick-order-description-field"),price=q("#quick-order-price"),payment=q("#quick-order-payment"),deposit=q("#quick-order-deposit"),depositField=q("#quick-order-deposit-field"),customPackageName=q("#quick-order-package-name"),customMaterials=q("#quick-order-custom-materials");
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
 function syncPackage(){const selected=!!pkg.value,opt=pkg.selectedOptions[0];clear.hidden=!selected;descField.hidden=false;desc.required=false;desc.disabled=false;if(selected){price.value=opt.dataset.price||"";let vinyls=[];try{vinyls=JSON.parse(opt.dataset.vinyls||"[]");}catch{}window.PedidoVinilos?.set(form,vinyls,{locked:true});}else{if(price.dataset.package==="true")price.value="";window.PedidoVinilos?.set(form,[],{locked:false});}price.dataset.package=selected?"true":"false";}
 function syncDeposit(){const s=payment.value==="Seña";depositField.hidden=!s;deposit.disabled=!s;deposit.required=s;if(payment.value==="No abonado")deposit.value="0";else if(payment.value==="Abonado")deposit.value=price.value;else deposit.value="";}
 function show(n){current=n;steps.forEach(x=>x.hidden=Number(x.dataset.step)!==n);indicators.forEach(x=>{let v=Number(x.dataset.stepIndicator);x.classList.toggle("is-active",v===n);x.classList.toggle("is-complete",v<n)});back.hidden=n===1;next.hidden=n===3;save.hidden=n!==3;caption.textContent="Paso "+n+" de 3 · "+titles[n];modal.querySelector(".new-order-dialog").scrollTop=0;steps[n-1].querySelector("input:not([type=hidden]):not([disabled]),select:not([disabled]),textarea:not([disabled])")?.focus({preventScroll:true});}
 function valid(){syncContact();let section=steps[current-1];if(current===2){const rows=[...section.querySelectorAll("[data-vinyl-row]")];rows.forEach(row=>row.querySelectorAll("[data-vinyl-material],[data-vinyl-color]").forEach(el=>el.setCustomValidity("")));let bad=rows.find(row=>!row.querySelector("[data-vinyl-material]").value||!row.querySelector("[data-vinyl-color]").value);if(bad){const material=bad.querySelector("[data-vinyl-material]"),color=bad.querySelector("[data-vinyl-color]"),target=material.value?color:material;target.setCustomValidity("Completá el vinilo y elegí su color, o eliminá la fila.");target.reportValidity();return false;}}
 for(const el of [...section.querySelectorAll("input,select,textarea")].filter(x=>!x.disabled&&x.type!=="hidden"&&x.offsetParent!==null)){if(!el.checkValidity()){el.reportValidity();return false;}}return true;}
 function open(){focus=document.activeElement;modal.hidden=false;document.body.classList.add("new-order-modal-open");show(1);requestAnimationFrame(()=>name.focus());}function close(){modal.hidden=true;document.body.classList.remove("new-order-modal-open");focus?.focus?.();}
 document.querySelectorAll("[data-open-new-order]").forEach(b=>b.addEventListener("click",open));
 window.addEventListener("calculator:open-order", event => {
   const payload=event.detail||{};
   if(!Array.isArray(payload.vinilos))return;
   form.reset();
   pkg.value="";
   customPackageName.value="";
   customMaterials.value="[]";
   desc.value=payload.descripcion||"Trabajo personalizado generado desde la calculadora de corte.";
   price.value=Number(payload.precio||0).toFixed(2);
   price.dataset.package="false";
   contactList.querySelectorAll("[data-contact-value]").forEach(input=>input.value="");
   syncContact();
   window.PedidoVinilos?.set(form,payload.vinilos,{locked:true});
   syncDeposit();
   open();
 }, { signal: globalController.signal });
 modal.querySelectorAll("[data-close-new-order]").forEach(b=>b.addEventListener("click",close));document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!modal.hidden)close()},{signal:globalController.signal});
 next.addEventListener("click",()=>{if(valid())show(Math.min(3,current+1))});back.addEventListener("click",()=>show(Math.max(1,current-1)));contactList.querySelectorAll("[data-contact-row]").forEach(configureContactRow);addContact.addEventListener("click",addContactRow);pkg.addEventListener("change",()=>{customPackageName.value="";customMaterials.value="[]";syncPackage();});clear.addEventListener("click",()=>{pkg.value="";syncPackage()});price.addEventListener("input",()=>{if(pkg.value){const entered=price.value;pkg.value="";syncPackage();price.value=entered;}if(payment.value==="Abonado")deposit.value=price.value});payment.addEventListener("change",syncDeposit);
 form.addEventListener("submit",e=>{syncContact();if(current!==3||!valid()){e.preventDefault();return;}let total=Number(price.value),paid=payment.value==="Abonado"?total:payment.value==="No abonado"?0:Number(deposit.value);if(payment.value==="Seña"&&(!(paid>0)||paid>=total)){e.preventDefault();deposit.setCustomValidity("La seña debe ser mayor a cero y menor que el precio total.");deposit.reportValidity();deposit.addEventListener("input",()=>deposit.setCustomValidity(""),{once:true});return;}if(form.dataset.nativeSubmitting==="true"){e.preventDefault();return;}form.dataset.nativeSubmitting="true";save.disabled=true;save.textContent="Guardando...";});
  window.addEventListener("orders:updated",event=>{if(event.detail?.form===form){close();form.reset();syncContact();syncPackage();syncDeposit();show(1);save.disabled=false;save.textContent="Guardar pedido";}},{signal:globalController.signal});
 syncContact();syncPackage();syncDeposit();show(1);
  


 // Edición: reutiliza la estructura visual del alta, dividida en los mismos tres pasos.
 const editModal=document.getElementById("edit-order-modal");
 const editForm=document.getElementById("edit-order-quick-form");
 if(editModal&&editForm){
   const sourceGrid=editForm.querySelector(".new-order-form-grid");
   const editDate=editForm.querySelector("#edit-order-date");
   const editDelete=document.getElementById("edit-order-delete-form");
   const oldFooter=editForm.querySelector(".new-order-form-footer");
   if(sourceGrid&&oldFooter&&!editForm.querySelector("[data-edit-step]")){
     const template=sourceGrid.querySelector("template[data-vinyl-template]");
     const nodes=[...sourceGrid.children].filter(node=>node!==template);
     const progress=document.createElement("div");progress.className="new-order-step-progress";progress.innerHTML='<div class="new-order-step-indicator is-active" data-edit-step-indicator="1"><i>1</i><span>Cliente</span></div><b></b><div class="new-order-step-indicator" data-edit-step-indicator="2"><i>2</i><span>Pedido</span></div><b></b><div class="new-order-step-indicator" data-edit-step-indicator="3"><i>3</i><span>Precio y entrega</span></div>';
     editForm.insertBefore(progress,sourceGrid);
     const sections=[1,2,3].map((n)=>{const section=document.createElement("section");section.className="new-order-step edit-order-step";section.dataset.editStep=String(n);if(n!==1)section.hidden=true;const heading=document.createElement("div");heading.className="new-order-step-heading";heading.innerHTML=[["Datos del cliente","Información y medios de contacto."],["Contenido del pedido","Descripción del trabajo y materiales."],["Precio y entrega","Estado, cobro y fecha estimada."]][n-1].map((x,i)=>i===0?"<h3>"+x+"</h3>":"<p>"+x+"</p>").join("");const grid=document.createElement("div");grid.className="new-order-form-grid";section.append(heading,grid);editForm.insertBefore(section,oldFooter);return {section,grid};});
     if(editDate){const dateField=editDate.closest(".new-order-field");if(dateField)sections[0].grid.appendChild(dateField);}
     nodes.forEach(node=>{
       const text=(node.textContent||"").toLowerCase(),id=node.querySelector("[id]")?.id||"",vinyl=node.matches(".new-order-field-wide")&&!!node.querySelector("[data-vinyl-selector]");
       const step=vinyl||/descripcion|información adicional/.test(text)||id==="edit-order-notes"||id==="edit-order-description"?2:(/nombre del cliente|whatsapp|instagram|correo electrónico|otro contacto/.test(text)?1:3);
       sections[step-1].grid.appendChild(node);
     });
     if(template)editForm.appendChild(template);
     const editHeading=editModal.querySelector(".new-order-dialog-heading");
     const editClose=editHeading?.querySelector("[data-close-edit-order]");
     const arrows=document.createElement("div");arrows.className="edit-order-header-arrows";
     arrows.innerHTML='<button type="button" class="edit-order-step-arrow" data-edit-back aria-label="Etapa anterior" title="Etapa anterior">‹</button><button type="button" class="edit-order-step-arrow" data-edit-next aria-label="Etapa siguiente" title="Etapa siguiente">›</button>';
     if(editClose)editHeading.insertBefore(arrows,editClose);
     oldFooter.replaceChildren();
     const left=document.createElement("div");left.className="edit-order-footer-secondary";
     const label=document.createElement("span");label.className="edit-order-step-caption";label.id="edit-order-step-label";label.textContent="Paso 1 de 3 · Datos del cliente";left.appendChild(label);
     const del=editForm.querySelector('button[form="edit-order-delete-form"]');if(del)left.appendChild(del);
     const right=document.createElement("div");right.className="edit-order-footer-primary";right.innerHTML='<button type="button" class="secondary-button" data-close-edit-order>Cancelar</button><button type="submit" class="primary-button" data-edit-save>Guardar cambios</button>';
     oldFooter.append(left,right);
     const editSections=[...editForm.querySelectorAll("[data-edit-step]")],editIndicators=[...editForm.querySelectorAll("[data-edit-step-indicator]")],editLabel=editForm.querySelector("#edit-order-step-label"),editBack=arrows.querySelector("[data-edit-back]"),editNext=arrows.querySelector("[data-edit-next]"),editSave=editForm.querySelector("[data-edit-save]");
     let editStep=1,editFocus=null;
     const editTitles=["Datos del cliente","Contenido del pedido","Precio y entrega"];
     function showEditStep(n){editStep=n;editSections.forEach(s=>s.hidden=Number(s.dataset.editStep)!==n);editIndicators.forEach(i=>{const k=Number(i.dataset.editStepIndicator);i.classList.toggle("is-active",k===n);i.classList.toggle("is-complete",k<n)});editLabel.textContent="Paso "+n+" de 3 · "+editTitles[n-1];editBack.disabled=n===1;editNext.disabled=n===3;editSave.hidden=false;editModal.querySelector(".edit-order-dialog").scrollTop=0;}
     function closeEdit(){editModal.hidden=true;document.body.classList.remove("new-order-modal-open");editFocus?.focus?.();}
     function openEdit(row,initialStep=1,focusSelector=null){
       editFocus=document.activeElement;editForm.action=row.dataset.orderEditUrl||row.dataset.editUrl||"";editDelete.action=(editForm.action||"").replace(/\/editar(?:\?.*)?$/,"/eliminar");
       const set=(id,value)=>{const el=editForm.querySelector("#"+id);if(el)el.value=value??"";};
       set("edit-order-date",row.dataset.orderDate);set("edit-order-name",row.dataset.orderClient);set("edit-order-whatsapp",row.dataset.orderWhatsapp);set("edit-order-instagram",row.dataset.orderInstagramValue||row.dataset.orderInstagram);set("edit-order-email",row.dataset.orderEmailValue||row.dataset.orderEmail);set("edit-order-other-contact",row.dataset.orderOtherContact);set("edit-order-description",row.dataset.orderDescription);set("edit-order-notes",row.dataset.orderNotes);set("edit-order-status",row.dataset.orderStatusValue||row.dataset.status);set("edit-order-delivery",row.dataset.orderDeliveryDate||row.dataset.delivery);set("edit-order-priority",row.dataset.orderPriorityValue||row.dataset.priority);set("edit-order-price",row.dataset.orderAmountTotal);set("edit-order-payment",row.dataset.orderPayment);set("edit-order-method",row.dataset.orderMethod);set("edit-order-deposit",row.dataset.orderAmount);
       const pay=editForm.querySelector("#edit-order-payment"),depositField=editForm.querySelector("#edit-order-deposit-field"),deposit=editForm.querySelector("#edit-order-deposit");if(pay&&depositField&&deposit){const isDeposit=pay.value==="Seña";depositField.hidden=!isDeposit;deposit.disabled=!isDeposit;deposit.required=isDeposit;}
       try{window.PedidoVinilos?.set(editForm,JSON.parse(row.dataset.orderVinyls||"[]"));}catch{window.PedidoVinilos?.set(editForm,[]);}
       editModal.hidden=false;document.body.classList.add("new-order-modal-open");showEditStep(initialStep);requestAnimationFrame(()=>{const target=focusSelector?editForm.querySelector(focusSelector):(initialStep===1?editForm.querySelector("#edit-order-name"):editSections[initialStep-1]?.querySelector('input:not([type="hidden"]):not([disabled]),select:not([disabled]),textarea:not([disabled])'));target?.focus({preventScroll:true});});
     }
     editBack.addEventListener("click",()=>showEditStep(Math.max(1,editStep-1)));editNext.addEventListener("click",()=>showEditStep(Math.min(3,editStep+1)));
     editIndicators.forEach(ind=>ind.addEventListener("click",()=>showEditStep(Number(ind.dataset.editStepIndicator))));
     editModal.querySelectorAll("[data-close-edit-order]").forEach(b=>b.addEventListener("click",closeEdit));
     editForm.addEventListener("submit",event=>{const total=Number(editForm.querySelector("#edit-order-price")?.value||0),paid=Number(editForm.querySelector("#edit-order-deposit")?.value||0),status=editForm.querySelector("#edit-order-payment")?.value;if(status==="Seña"&&(!(paid>0)||paid>=total)){event.preventDefault();showEditStep(3);const field=editForm.querySelector("#edit-order-deposit");field.setCustomValidity("La seña debe ser mayor a cero y menor que el precio total.");field.reportValidity();field.addEventListener("input",()=>field.setCustomValidity(""),{once:true});return;}if(editForm.dataset.submitting==="true"){event.preventDefault();return;}editForm.dataset.submitting="true";editSave.disabled=true;editSave.textContent="Guardando...";});
      window.addEventListener("orders:updated",event=>{if(event.detail?.form===editForm||event.detail?.form===editDelete)closeEdit();},{signal:globalController.signal});
     document.addEventListener("click",event=>{
       const row=event.target.closest(".orders-table-row");
       if(!row||event.target.closest("a,button,form,input,select,textarea"))return;
       const cell=event.target.closest("td");
       if(!cell)return;
       // La columna pulsada determina el paso inicial del popup.
       const targetByColumn={
         0:{step:1,selector:"#edit-order-name"},
         1:{step:3,selector:"#edit-order-status"},
         2:{step:1,selector:"#edit-order-name"},
         3:{step:2,selector:"[data-vinyl-material]"},
         4:{step:3,selector:"#edit-order-delivery"},
         5:{step:1,selector:"#edit-order-name"}
       };
       const target=targetByColumn[cell.cellIndex]||targetByColumn[1];
       event.preventDefault();
       openEdit(row,target.step,target.selector);
     },{signal:globalController.signal});
     document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!editModal.hidden)closeEdit();},{signal:globalController.signal});
   }
 }
 const ticketModal=document.getElementById("order-ticket-modal");
  const ticketContent=document.getElementById("order-ticket-content");
  const ticketTitle=document.getElementById("order-ticket-title");
  function ticketValue(row,key){return row.dataset[key]||"";}
  function ticketAdd(label,value){
    if(value===undefined||value===null||value==="")return;
    const item=document.createElement("div");item.className="calendar-order-detail";
    if(label==="Descripción"||label==="Información adicional")item.classList.add("is-wide-detail");
    const name=document.createElement("span");name.className="calendar-order-detail-label";name.textContent=label;
    const content=document.createElement("strong");content.textContent=value;item.append(name,content);ticketContent.appendChild(item);
  }
  function ticketAddPair(entries){
    const pair=document.createElement("div");pair.className="calendar-order-detail-pair";
    entries.forEach(([label,value])=>{
      if(value===undefined||value===null||value==="")return;
      const item=document.createElement("div");item.className="calendar-order-detail";
      const name=document.createElement("span");name.className="calendar-order-detail-label";name.textContent=label;
      const content=document.createElement("strong");content.textContent=value;item.append(name,content);pair.appendChild(item);
    });
    if(pair.childElementCount)ticketContent.appendChild(pair);
  }
  function ticketMoney(value){return window.money?window.money(value):"$"+(Number(value)||0).toLocaleString("es-AR");}
  function ticketPaymentSummary(row){
    const total=Number(ticketValue(row,"orderAmountTotal"))||0;
    const amount=Number(ticketValue(row,"orderAmount"))||0;
    const status=ticketValue(row,"orderPayment");
    const deposit=status==="Seña"?amount:null;
    const paid=status==="Abonado"?(amount||total):null;
    const summary=document.createElement("section");summary.className="order-ticket-payment-summary";
    const cards=document.createElement("div");cards.className="order-ticket-payment-cards";
    [["Precio estimado",ticketMoney(total),"estimated"],["Seña",deposit===null?"—":ticketMoney(deposit),"deposit"],["Precio abonado",paid===null?"—":ticketMoney(paid),"paid"]].forEach(([label,value,kind])=>{
      const card=document.createElement("div");card.className="order-ticket-payment-card is-"+kind;
      const title=document.createElement("span");title.textContent=label;
      const amountNode=document.createElement("strong");amountNode.textContent=value;
      card.append(title,amountNode);cards.appendChild(card);
    });
    summary.appendChild(cards);ticketContent.appendChild(summary);
  }
  function openTicket(row){
    if(!ticketModal||!ticketContent)return;
    const number=ticketValue(row,"orderNumber"),client=ticketValue(row,"orderClient");
    ticketTitle.replaceChildren();const ticketNumber=document.createElement("span");ticketNumber.className="calendar-order-ticket-number";ticketNumber.textContent="#"+number;const ticketClient=document.createElement("span");ticketClient.className="calendar-order-ticket-client-name";ticketClient.textContent=client||"Sin cliente";ticketTitle.append(ticketNumber,document.createTextNode(" "),ticketClient);
    ticketContent.replaceChildren();
    ticketAdd("Descripción",ticketValue(row,"orderDescription"));
    ticketAddPair([["Estado",ticketValue(row,"status")],["Prioridad",ticketValue(row,"priority")]]);
    ticketAdd("WhatsApp",ticketValue(row,"orderWhatsapp"));
    ticketAdd("Instagram",ticketValue(row,"orderInstagramValue"));
    ticketAdd("Correo",ticketValue(row,"orderEmailValue"));
    ticketAdd("Otro contacto",ticketValue(row,"orderOtherContact"));
    ticketAddPair([["Fecha del pedido",ticketValue(row,"orderDate")],["Fecha de entrega",ticketValue(row,"orderDeliveryDate")]]);
    ticketAddPair([["Estado del pago",ticketValue(row,"orderPayment")],["Medio de pago",ticketValue(row,"orderMethod")]]);

    ticketAdd("Información adicional",ticketValue(row,"orderNotes"));
    try{
      const vinyls=JSON.parse(row.dataset.orderVinyls||"[]");
      const insumos=JSON.parse(row.dataset.orderInsumos||"[]");
      const materials=[
        ...vinyls.map(v=>({
          nombre:v.insumoNombre||v.nombre||"Vinilo",
          detalle:[v.colorNombre,(Number(v.cantidad||1)).toLocaleString("es-AR")+" m"].filter(Boolean).join(" · "),
          color:/^#[0-9A-F]{6}$/i.test(String(v.colorHex||""))?v.colorHex:"#e8e3ed"
        })),
        ...insumos.map(item=>({
          nombre:item.nombre||"Insumo",
          detalle:[Number(item.cantidad||0).toLocaleString("es-AR"),item.unidad||"unidad"].filter(Boolean).join(" "),
          color:"#b9a8d5"
        }))
      ];
      if(materials.length){
        const section=document.createElement("section");section.className="order-ticket-materials";
        const heading=document.createElement("h3");heading.className="order-ticket-materials-heading";heading.textContent="Insumos del pedido";
        const list=document.createElement("ul");list.className="order-ticket-materials-list";
        materials.forEach(material=>{
          const item=document.createElement("li");item.className="order-ticket-material";
          const swatch=document.createElement("span");swatch.className="order-ticket-material-swatch";swatch.style.setProperty("--ticket-material-color",material.color);
          const text=document.createElement("span");text.className="order-ticket-material-text";
          const name=document.createElement("strong");name.textContent=material.nombre;
          const detail=document.createElement("small");detail.textContent=material.detalle;
          text.append(name);if(material.detalle)text.append(detail);item.append(swatch,text);list.appendChild(item);
        });
        section.append(heading,list);ticketContent.appendChild(section);
      }
    }catch(error){console.warn("No se pudieron mostrar los insumos del ticket:",error);}
    const detailItems=ticketContent.querySelectorAll(".calendar-order-detail");
    detailItems[detailItems.length-1]?.classList.add("is-last-detail");
    ticketPaymentSummary(row);
    ticketModal.hidden=false;document.body.classList.add("calendar-modal-open");
  }
  document.addEventListener("click",event=>{
    const deliveryTrigger=event.target.closest("[data-open-delivery-ticket]");
    if(deliveryTrigger){
      event.preventDefault();
      event.stopPropagation();
      const orderId=deliveryTrigger.dataset.orderId;
      const row=Array.from(document.querySelectorAll(".orders-table-row"))
        .find(item=>item.dataset.orderId===orderId);
      if(row)openTicket(row);
      return;
    }
    const trigger=event.target.closest("[data-open-order-ticket]");
    if(trigger){event.preventDefault();event.stopPropagation();const row=trigger.closest(".orders-table-row");if(row)openTicket(row);}
    if(event.target.closest("[data-ticket-close]")){ticketModal.hidden=true;document.body.classList.remove("calendar-modal-open");}
  },{signal:globalController.signal});
   document.addEventListener("keydown",event=>{if(event.key==="Escape"&&ticketModal&&!ticketModal.hidden){ticketModal.hidden=true;document.body.classList.remove("calendar-modal-open");}},{signal:globalController.signal});

})();