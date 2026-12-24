document.addEventListener("DOMContentLoaded",()=>{
 const modal=document.getElementById("new-order-modal"),form=document.getElementById("new-order-quick-form");if(!modal||!form)return;
 const q=s=>form.querySelector(s),name=q('[name="nombre"]'),type=q("#quick-order-contact-type"),contact=q("#quick-order-contact-value"),label=q("#quick-order-contact-label"),pkg=q("#quick-order-package"),clear=q("#quick-order-package-clear"),desc=q("#quick-order-description"),descField=q("#quick-order-description-field"),price=q("#quick-order-price"),payment=q("#quick-order-payment"),deposit=q("#quick-order-deposit"),depositField=q("#quick-order-deposit-field");
 const steps=[...form.querySelectorAll("[data-step]")],indicators=[...form.querySelectorAll("[data-step-indicator]")],back=q("#new-order-step-back"),next=q("#new-order-step-next"),save=q("#new-order-submit"),caption=q("#new-order-step-caption");let current=1,focus=null;
 const titles={1:"Datos del cliente",2:"Contenido del pedido",3:"Precio y entrega"};
 function syncContact(){const t=type.value,meta={whatsapp:["Número de WhatsApp","11 1234-5678"],instagram:["Usuario de Instagram","@usuario"],otro:["Otro medio de contacto","Teléfono, usuario o referencia"]}[t];label.innerHTML=meta[0]+" <b>*</b>";contact.placeholder=meta[1];["whatsapp","instagram","other-contact"].forEach(k=>q("#quick-order-"+k).value="");q("#quick-order-"+(t==="otro"?"other-contact":t)).value=contact.value.trim();}
 function syncPackage(){const selected=!!pkg.value,opt=pkg.selectedOptions[0];clear.hidden=!selected;descField.hidden=false;desc.required=false;desc.disabled=false;if(selected){price.value=opt.dataset.price||"";}else if(price.dataset.package==="true")price.value="";price.dataset.package=selected?"true":"false";}
 function syncDeposit(){const s=payment.value==="Seña";depositField.hidden=!s;deposit.disabled=!s;deposit.required=s;if(payment.value==="No abonado")deposit.value="0";else if(payment.value==="Abonado")deposit.value=price.value;else deposit.value="";}
 function show(n){current=n;steps.forEach(x=>x.hidden=Number(x.dataset.step)!==n);indicators.forEach(x=>{let v=Number(x.dataset.stepIndicator);x.classList.toggle("is-active",v===n);x.classList.toggle("is-complete",v<n)});back.hidden=n===1;next.hidden=n===3;save.hidden=n!==3;caption.textContent="Paso "+n+" de 3 · "+titles[n];modal.querySelector(".new-order-dialog").scrollTop=0;steps[n-1].querySelector("input:not([type=hidden]):not([disabled]),select:not([disabled]),textarea:not([disabled])")?.focus({preventScroll:true});}
 function valid(){syncContact();let section=steps[current-1];if(current===2){let bad=[...section.querySelectorAll("[data-vinyl-row]")].find(r=>!r.querySelector("[data-vinyl-material]").value||!r.querySelector("[data-vinyl-color]").value);if(bad){let m=bad.querySelector("[data-vinyl-material]");m.setCustomValidity("Completá vinilo y color, o eliminá la fila.");m.reportValidity();m.addEventListener("change",()=>m.setCustomValidity(""),{once:true});return false;}}
 for(const el of [...section.querySelectorAll("input,select,textarea")].filter(x=>!x.disabled&&x.type!=="hidden"&&x.offsetParent!==null)){if(!el.checkValidity()){el.reportValidity();return false;}}return true;}
 function open(){focus=document.activeElement;modal.hidden=false;document.body.classList.add("new-order-modal-open");show(1);requestAnimationFrame(()=>name.focus());}function close(){modal.hidden=true;document.body.classList.remove("new-order-modal-open");focus?.focus?.();}
 document.querySelectorAll("[data-open-new-order]").forEach(b=>b.addEventListener("click",open));modal.querySelectorAll("[data-close-new-order]").forEach(b=>b.addEventListener("click",close));document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!modal.hidden)close()});
 next.addEventListener("click",()=>{if(valid())show(Math.min(3,current+1))});back.addEventListener("click",()=>show(Math.max(1,current-1)));type.addEventListener("change",syncContact);contact.addEventListener("input",syncContact);pkg.addEventListener("change",syncPackage);clear.addEventListener("click",()=>{pkg.value="";syncPackage()});price.addEventListener("input",()=>{if(pkg.value){const entered=price.value;pkg.value="";syncPackage();price.value=entered;}if(payment.value==="Abonado")deposit.value=price.value});payment.addEventListener("change",syncDeposit);
 form.addEventListener("submit",e=>{syncContact();if(current!==3||!valid()){e.preventDefault();return;}let total=Number(price.value),paid=payment.value==="Abonado"?total:payment.value==="No abonado"?0:Number(deposit.value);if(payment.value==="Seña"&&(!(paid>0)||paid>=total)){e.preventDefault();deposit.setCustomValidity("La seña debe ser mayor a cero y menor que el precio total.");deposit.reportValidity();deposit.addEventListener("input",()=>deposit.setCustomValidity(""),{once:true});return;}save.disabled=true;save.textContent="Guardando...";});
 syncContact();syncPackage();syncDeposit();show(1);
  const editModal = document.getElementById("edit-order-modal");
  const editForm = document.getElementById("edit-order-quick-form");
  const editDeleteForm = document.getElementById("edit-order-delete-form");
  if (editModal && editForm) {
    const editGrid = editForm.querySelector(".new-order-form-grid");
    const originalFooter = editForm.querySelector(".new-order-form-footer");
    const dateField = editForm.querySelector("#edit-order-date")?.closest(".new-order-field");
    const allFields = editGrid ? Array.from(editGrid.children) : [];
    const stepDefinitions = [
      { title: "Cliente", description: "Datos de contacto del cliente.", ids: ["edit-order-name","edit-order-whatsapp","edit-order-instagram","edit-order-email","edit-order-other-contact"] },
      { title: "Pedido", description: "Detalle del trabajo y materiales utilizados.", ids: ["edit-order-description","edit-order-notes"] },
      { title: "Precio y entrega", description: "Estado, fechas y datos de cobro.", ids: ["edit-order-status","edit-order-delivery","edit-order-priority","edit-order-price","edit-order-payment","edit-order-method","edit-order-deposit"] }
    ];
    const steps = stepDefinitions.map((definition,index) => {
      const section = document.createElement("section");
      section.className = "new-order-step edit-order-step";
      section.dataset.editStep = String(index+1);
      const heading = document.createElement("div");
      heading.className = "new-order-step-heading";
      const h = document.createElement("h3"); h.textContent = definition.title;
      const p = document.createElement("p"); p.textContent = definition.description;
      heading.append(h,p);
      const grid = document.createElement("div"); grid.className = "new-order-form-grid";
      section.append(heading,grid);
      return {section,grid,definition};
    });
    if (editGrid && originalFooter) {
      const progress = document.createElement("div");
      progress.className = "new-order-step-progress";
      progress.setAttribute("aria-label","Progreso de edición");
      ["Cliente","Pedido","Precio y entrega"].forEach((label,index) => {
        if(index) progress.appendChild(document.createElement("b"));
        const item=document.createElement("div");item.className="new-order-step-indicator";item.dataset.editStepIndicator=String(index+1);
        const number=document.createElement("i");number.textContent=String(index+1);
        const caption=document.createElement("span");caption.textContent=label;item.append(number,caption);progress.appendChild(item);
      });
      const formTop = document.createElement("div");formTop.className="edit-order-steps";
      editGrid.before(progress,formTop);
      if(dateField) steps[0].grid.appendChild(dateField);
      allFields.forEach(field => {
        const control=field.querySelector("input,select,textarea");
        const id=control?.id || "";
        const target=steps.find(step=>step.definition.ids.includes(id));
        const vinyl=field.querySelector("[data-vinyl-selector]");
        (vinyl ? steps[1] : target || steps[1]).grid.appendChild(field);
      });
      steps.forEach(step=>formTop.appendChild(step.section));
      editGrid.remove();
      const footer=document.createElement("div");footer.className="new-order-form-footer edit-order-form-footer";
      const caption=document.createElement("span");caption.id="edit-order-step-caption";
      const leftActions=document.createElement("div");leftActions.className="edit-order-footer-secondary";
      const actions=document.createElement("div");actions.className="edit-order-footer-primary";
      const deleteButton=originalFooter.querySelector(".delete-order-button");
      const cancelButton=originalFooter.querySelector("[data-close-edit-order]");
      const back=document.createElement("button");back.type="button";back.className="secondary-button";back.id="edit-order-step-back";back.textContent="Anterior";back.hidden=true;
      const next=document.createElement("button");next.type="button";next.className="primary-button";next.id="edit-order-step-next";next.textContent="Continuar";
      const save=document.createElement("button");save.type="submit";save.className="primary-button";save.id="edit-order-submit";save.textContent="Guardar Pedido";save.hidden=true;
      if(deleteButton) leftActions.appendChild(deleteButton);
      if(cancelButton) leftActions.appendChild(cancelButton);
      actions.append(back,next,save);
      footer.append(caption,leftActions,actions);
      originalFooter.remove();
      editForm.appendChild(footer);
      let activeStep=1;
      const showEditStep=(number)=>{
        activeStep=number;
        steps.forEach((step,index)=>step.section.hidden=index+1!==number);
        progress.querySelectorAll("[data-edit-step-indicator]").forEach(item=>{
          const value=Number(item.dataset.editStepIndicator);
          item.classList.toggle("is-active",value===number);
          item.classList.toggle("is-complete",value<number);
        });
        back.hidden=number===1;next.hidden=number===3;save.hidden=number!==3;
        caption.textContent="Paso "+number+" de 3 · "+stepDefinitions[number-1].title;
        editModal.querySelector(".edit-order-dialog").scrollTop=0;
      };
      const validateEditStep=()=>{
        const section=steps[activeStep-1].section;
        for(const field of section.querySelectorAll("input,select,textarea")){
          if(field.disabled || field.type==="hidden" || field.offsetParent===null) continue;
          if(!field.checkValidity()){field.reportValidity();return false;}
        }
        const invalidVinyl=section.querySelector("[data-vinyl-row] select:invalid");
        if(invalidVinyl){invalidVinyl.reportValidity();return false;}
        return true;
      };
      next.addEventListener("click",()=>{if(validateEditStep())showEditStep(Math.min(3,activeStep+1));});
      back.addEventListener("click",()=>showEditStep(Math.max(1,activeStep-1)));
      progress.querySelectorAll("[data-edit-step-indicator]").forEach(item=>{
        item.setAttribute("role","button");
        item.setAttribute("tabindex","0");
        item.setAttribute("aria-label","Ir al paso "+item.dataset.editStepIndicator);
        const goToStep=()=>{
          const target=Number(item.dataset.editStepIndicator);
          if(target>activeStep && !validateEditStep()) return;
          showEditStep(target);
        };
        item.addEventListener("click",goToStep);
        item.addEventListener("keydown",event=>{
          if(event.key==="Enter" || event.key===" "){event.preventDefault();goToStep();}
        });
      });
      editForm.addEventListener("submit",event=>{
        if(activeStep!==3){event.preventDefault();return;}
        for(const field of editForm.querySelectorAll("input,select,textarea")){
          if(field.disabled || field.type==="hidden") continue;
          if(!field.checkValidity()){event.preventDefault();showEditStep(Number(field.closest("[data-edit-step]")?.dataset.editStep||3));field.reportValidity();return;}
        }
      });
      showEditStep(1);
    }
    const edit = (id) => document.getElementById(id);
    const fields = {
      date: edit("edit-order-date"), name: edit("edit-order-name"), whatsapp: edit("edit-order-whatsapp"),
      instagram: edit("edit-order-instagram"), email: edit("edit-order-email"), otherContact: edit("edit-order-other-contact"), description: edit("edit-order-description"),
      notes: edit("edit-order-notes"), delivery: edit("edit-order-delivery"),
      status: edit("edit-order-status"), priority: edit("edit-order-priority"), price: edit("edit-order-price"),
      payment: edit("edit-order-payment"), method: edit("edit-order-method"), deposit: edit("edit-order-deposit"),
      depositField: edit("edit-order-deposit-field"), subtitle: edit("edit-order-subtitle")
    };
    let editPreviousFocus = null;
    function updateEditDeposit() {
      const isDeposit = fields.payment.value === "Seña";
      fields.depositField.hidden = !isDeposit;
      fields.deposit.disabled = !isDeposit && fields.payment.value !== "Abonado";
      fields.deposit.required = isDeposit;
      if (fields.payment.value === "No abonado") fields.deposit.value = "0";
      if (fields.payment.value === "Abonado") fields.deposit.value = fields.price.value;
    }
    function openEdit(card) {
      editPreviousFocus = document.activeElement;
      editForm.action = card.dataset.orderEditUrl;
      if (editDeleteForm) editDeleteForm.action = card.dataset.orderEditUrl.replace(/\/editar(?:[?#].*)?$/, "/eliminar");
      fields.subtitle.textContent = "Pedido #" + card.dataset.orderNumber + " · " + card.dataset.orderClient;
      fields.date.value = card.dataset.orderDate || "";
      fields.name.value = card.dataset.orderClient || "";
      fields.whatsapp.value = card.dataset.orderWhatsapp || "";
      fields.instagram.value = card.dataset.orderInstagramValue || "";
      fields.email.value = card.dataset.orderEmailValue || "";
      fields.otherContact.value = card.dataset.orderOtherContact || "";
      fields.description.value = card.dataset.orderDescription || "";
      fields.notes.value = card.dataset.orderNotes || "";
      fields.delivery.value = card.dataset.orderDeliveryDate || "";
      fields.status.value = card.dataset.orderStatusValue || "Pendiente";
      fields.priority.value = card.dataset.orderPriorityValue || "Normal";
      fields.price.value = card.dataset.orderAmountTotal || "";
      fields.payment.value = card.dataset.orderPayment || "No abonado";
      fields.method.value = card.dataset.orderMethod || "Efectivo";
      fields.deposit.value = card.dataset.orderAmount || "0";
      try { window.PedidoVinilos?.set(editForm, JSON.parse(card.dataset.orderVinyls || "[]")); } catch { window.PedidoVinilos?.set(editForm, []); }
      updateEditDeposit();
      editModal.hidden = false;
      document.body.classList.add("new-order-modal-open");
      requestAnimationFrame(() => fields.name.focus());
    }
    function closeEdit() {
      editModal.hidden = true;
      document.body.classList.remove("new-order-modal-open");
      if (editPreviousFocus && typeof editPreviousFocus.focus === "function") editPreviousFocus.focus();
    }
    document.addEventListener("click", event => {
      const whatsappButton = event.target.closest(".order-whatsapp-button");
      if (whatsappButton) {
        event.preventDefault(); event.stopPropagation();
        let number = (whatsappButton.dataset.orderWhatsapp || "").replace(/\D/g, "");
        if (number.startsWith("00")) number = number.slice(2);
        if (number.startsWith("549")) { }
        else if (number.startsWith("54")) number = "549" + number.slice(2).replace(/^0+/, "");
        else number = "549" + number.replace(/^0+/, "");
        if (number.length >= 11) window.open("https://wa.me/" + number, "_blank", "noopener,noreferrer");
        return;
      }
      const instagramButton = event.target.closest(".order-instagram-button");
      if (instagramButton) {
        event.preventDefault(); event.stopPropagation();
        let profile = (instagramButton.dataset.orderInstagramLink || "").trim();
        profile = profile.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@+/, "").split(/[/?#]/)[0];
        if (profile) window.open("https://www.instagram.com/" + encodeURIComponent(profile) + "/", "_blank", "noopener,noreferrer");
        return;
      }
      const card = event.target.closest(".order-card-link");
      if (card && !event.target.closest("button, form")) {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault(); openEdit(card);
      }
    });
    editModal.querySelectorAll("[data-close-edit-order]").forEach(button => button.addEventListener("click", closeEdit));
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && !editModal.hidden) closeEdit();
    });
    fields.payment.addEventListener("change", updateEditDeposit);
    fields.price.addEventListener("input", () => {
      if (fields.payment.value === "Abonado") fields.deposit.value = fields.price.value;
    });
    editForm.addEventListener("submit", event => {
      if (!editForm.reportValidity()) { event.preventDefault(); return; }
      const total = Number(fields.price.value);
      const paid = fields.payment.value === "Abonado" ? total : fields.payment.value === "No abonado" ? 0 : Number(fields.deposit.value);
      if (fields.payment.value === "Seña" && (!(paid > 0) || paid >= total)) {
        event.preventDefault();
        fields.deposit.setCustomValidity("La seña debe ser mayor a cero y menor que el precio total.");
        fields.deposit.reportValidity();
        fields.deposit.addEventListener("input", () => fields.deposit.setCustomValidity(""), { once: true });
      }
    });
  }

});