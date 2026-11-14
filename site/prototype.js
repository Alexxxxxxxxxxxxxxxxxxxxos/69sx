(() => {
  "use strict";
  const tabs=[...document.querySelectorAll(".proto-nav [role=tab]")];
  const nav=document.querySelector(".proto-nav");
  const menu=document.querySelector(".proto-menu");
  const panel=document.getElementById("proto-panel");
  const heading=document.getElementById("proto-heading-text");
  const icon=document.getElementById("proto-heading-icon");
  const list=document.getElementById("proto-list");
  const reading=document.getElementById("proto-reading");
  const readingTitle=document.getElementById("reading-title");
  const readingBody=document.getElementById("reading-body");
  const readingTimeline=document.getElementById("reading-timeline");
  const readingFuture=document.getElementById("reading-future");
  const readingMusic=document.getElementById("reading-music");
  const readingTech=document.getElementById("reading-tech");
  const readingMore=document.getElementById("reading-more");
  const contentByKey={"who-i-am":readingBody,"where-ive-been":readingTimeline,"the-future":readingFuture,"music":readingMusic,"tech":readingTech,"more":readingMore};
  let activeContent="who-i-am";
  const labels={about:"about me",music:"music",tech:"tech",more:"more"};
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  let selected=tabs.findIndex(tab=>tab.getAttribute("aria-selected")==="true");
  if(selected<0)selected=0;
  let fade=null;
  let readingFade=null;
  let bodyFade=null;

  function updateReading(text, requestedKey=null, initial=false) {
    if(!reading || !readingTitle || !readingBody || !readingTimeline || !readingFuture) return;
    reading.hidden=false;
    const key=contentByKey[requestedKey] ? requestedKey : null;
    const content=key ? contentByKey[key] : null;
    const changed=readingTitle.textContent!==text || activeContent!==key;
    if(!changed && !initial) return;
    let titleStart=0;
    if(readingFade) {
      const current=parseFloat(window.getComputedStyle(readingTitle).opacity);
      titleStart=Number.isFinite(current)?current:0;
      readingFade.cancel();
      readingFade=null;
    }
    if(bodyFade){bodyFade.cancel();bodyFade=null;}
    readingTitle.textContent=text;
    Object.entries(contentByKey).forEach(([itemKey,node])=>{node.hidden=itemKey!==key;});
    activeContent=key;
    reading.classList.toggle("is-timeline",key==="where-ive-been");
    reading.classList.toggle("is-prose",key==="who-i-am" || key==="the-future" || key==="tech" || key==="more");
    reading.classList.toggle("is-coverflow",key==="music");
    if(key==="music" && window.portfolioPictureFlow) window.portfolioPictureFlow.show();
    if(reduced.matches) return;
    if(typeof readingTitle.animate==="function") {
      const animation=readingTitle.animate(
        [{opacity:titleStart,transform:"translateY(6px)"},{opacity:1,transform:"translateY(0)"}],
        {duration:580,easing:"cubic-bezier(.22,.8,.25,1)"}
      );
      readingFade=animation;
      animation.onfinish=()=>{if(readingFade===animation)readingFade=null;};
    }
    if(content && typeof content.animate==="function") {
      const animation=content.animate(
        [{opacity:0,transform:"translateY(7px)"},{opacity:1,transform:"translateY(0)"}],
        {duration:580,delay:70,fill:"backwards",easing:"cubic-bezier(.22,.8,.25,1)"}
      );
      bodyFade=animation;
      animation.onfinish=()=>{if(bodyFade===animation)bodyFade=null;};
    }
  }

  function alignPanel() {
    const tab=tabs[selected];
    if(!tab || !menu || !panel || !nav) return;
    const menuBox=menu.getBoundingClientRect();
    const tabCenter=tab.offsetLeft+tab.offsetWidth/2;
    // Keep the category rail in place as the selection changes.
    const rail=0;
    nav.style.setProperty("--rail-x",rail+"px");
    const headingWidth=heading.getBoundingClientRect().width;
    const iconWidth=icon.getBoundingClientRect().width || 20;
    const panelWidth=panel.getBoundingClientRect().width;
    const desired=tabCenter+rail-headingWidth/2;
    const min=8-menuBox.left+iconWidth+12;
    const max=Math.max(min,window.innerWidth-menuBox.left-panelWidth-20);
    panel.style.setProperty("--panel-x",Math.max(min,Math.min(desired,max))+"px");
  }

  function select(index, focus=false) {
    const n=(index+tabs.length)%tabs.length;
    const changed=n!==selected;
    let fromOpacity=0.42;
    if(fade) {
      fromOpacity=parseFloat(window.getComputedStyle(panel).opacity) || 0.42;
      fade.cancel();
      fade=null;
    }
    selected=n;
    tabs.forEach((tab,i) => {tab.setAttribute("aria-selected",String(i===n));tab.tabIndex=i===n?0:-1;});
    const tab=tabs[n], section=tab.dataset.section;
    panel.setAttribute("aria-labelledby",tab.id);
    heading.textContent=labels[section];
    icon.src=tab.querySelector("img").getAttribute("src");
    list.hidden=section!=="about";
    if(readingTitle) {
      const activeRow=list.querySelector('[aria-pressed="true"]')||list.querySelector("button");
      const activeLabel=activeRow && activeRow.querySelector("span");
      updateReading(section==="about" && activeLabel ? activeLabel.textContent : (section==="more" ? "contact" : labels[section]),
        section==="about" && activeRow ? activeRow.dataset.copy || null : (["music","tech","more"].includes(section) ? section : null));
    }
    alignPanel();
    if(changed && !reduced.matches && typeof panel.animate==="function") {
      fade=panel.animate([{opacity:fromOpacity},{opacity:1}],{duration:580,easing:"cubic-bezier(.22,.8,.25,1)"});
      fade.onfinish=()=>{fade=null;};
    }
    if(focus)tab.focus();
  }

  tabs.forEach((tab,i)=>tab.addEventListener("click",()=>select(i)));
  function chooseItem(button) {
    list.querySelectorAll("button").forEach(item=>item.setAttribute("aria-pressed",String(item===button)));
    const label=button.querySelector("span");
    if(readingTitle && label) updateReading(label.textContent,button.dataset.copy || null);
  }
  list.addEventListener("click",event=>{
    const button=event.target.closest("button");
    if(button)chooseItem(button);
  });
  document.addEventListener("keydown",event=>{
    if(event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target=event.target;
    if(reading && target && reading.contains(target)) {
      const flow=document.getElementById("album-flow");
      if(event.key==="Escape" || (event.key==="ArrowUp" && flow && flow.contains(target))){event.preventDefault();tabs[selected].focus();}
      return;
    }
    if(target && (target.isContentEditable || (target.closest && target.closest('input, textarea, select, [contenteditable="true"], [role="textbox"]')))) return;
    const onTab=tabs.includes(document.activeElement);
    const buttons=[...list.querySelectorAll("button")];
    const row=buttons.indexOf(document.activeElement);
    if(event.key==="ArrowLeft" || event.key==="ArrowRight") {
      event.preventDefault(); select(selected+(event.key==="ArrowRight"?1:-1),true);
    }else if(event.key==="ArrowDown" && tabs[selected].dataset.section==="music") {
      event.preventDefault();
      const flow=document.getElementById("album-flow");
      if(flow)flow.focus();
    }else if(event.key==="ArrowDown" && !list.hidden) {
      event.preventDefault();
      if(row<0) {
        const chosen=list.querySelector('[aria-pressed="true"]')||buttons[0];
        if(chosen)chosen.focus();
      }else {
        const next=buttons[Math.min(buttons.length-1,row+1)];
        if(next){next.focus();chooseItem(next);}
      }
    }else if(event.key==="ArrowUp" && row>=0) {
      event.preventDefault();
      if(row===0)tabs[selected].focus();
      else {const prev=buttons[row-1];prev.focus();chooseItem(prev);}
    }else if(event.key==="Escape" && row>=0) {
      event.preventDefault();tabs[selected].focus();
    }else if(event.key==="ArrowUp" && row<0 && !onTab) {
      event.preventDefault();tabs[selected].focus();
    }else if(onTab && (event.key==="Home" || event.key==="End")) {
      event.preventDefault();select(event.key==="Home"?0:tabs.length-1,true);
    }
  });
  window.addEventListener("resize",alignPanel);
  reduced.addEventListener("change",event=>{
    if(!event.matches)return;
    if(fade){fade.cancel();fade=null;}
    if(readingFade){readingFade.cancel();readingFade=null;}
    if(bodyFade){bodyFade.cancel();bodyFade=null;}
  });
  updateReading(readingTitle.textContent,"who-i-am",true);
  alignPanel();
  if(document.fonts && document.fonts.ready) document.fonts.ready.then(alignPanel);
})();
