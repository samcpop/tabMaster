
const method = document.getElementsByClassName("method");
chrome.commands.getAll((commands) => {
  const byName = Object.fromEntries(commands.map((c) => [c.name, c.shortcut]));

  
  
  method[0].querySelectorAll('span')[1].textContent = 'tabMaster';
  setTimeout(()=>method[0].querySelectorAll('span')[1].textContent = byName["_execute_action"] || "not set", 2000);

  method[1].querySelectorAll('span')[1].textContent = byName["stop-tab"] || "not set";
  method[2].querySelectorAll('span')[1].textContent = byName["stop-window"] || "not set";
  method[3].querySelectorAll('span')[1].textContent = byName["stop-other-windows"] || "not set";
});


document.addEventListener("click", e => {
  let el;
  const type = ['label', 'shortcut'].find(c => (el = e.target.closest(`.${c}`)));
  
  if (type==='label') {
    const action = [ 
      "discard_current_tab", "discard_all_in_window", "discard_all_but_window"
    ][[...document.querySelectorAll(`.label`)].indexOf(el) - 1];

    chrome.runtime.sendMessage({ action });
    // window.close();
  } 
  else if (type==='shortcut'){
    e.stopPropagation();
    e.preventDefault();
    chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
    // window.close();
  }
});

