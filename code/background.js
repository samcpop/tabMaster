// --- Shared Router ---
async function handleAction(action) {
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab && action !== "discard_all_but_window") return;

  switch (action) {
    case "stop-tab":
    case "discard_current_tab":
      await discardAllInSelection(activeTab);
      break;
    case "stop-window":
    case "discard_all_in_window":
      await discardAllInWindow(activeTab);
      break;
    case "stop-other-windows":
    case "discard_all_but_window":
      await discardAllButWindow();
      break;
  }
}

// --- Listeners ---
chrome.commands.onCommand.addListener((command) => {
  handleAction(command);
});

chrome.runtime.onMessage.addListener((message) => {
  if (message.action) {
    handleAction(message.action);
  }
});

// --- Tab Operations ---
async function toggleTabState(subTab, refTab = subTab) {
  if (refTab.discarded) {
    if (subTab.discarded) await reactivateTab(subTab);
  } else {
    if (!subTab.discarded) await suspendTab(subTab);
  }
}

async function suspendTab(tab, tabId) {
  try {
    await chrome.tabs.discard(tab?.id || tabId);
  } catch (e) {
    // Chrome refuses to discard active tab in focused window — safe to ignore
  }
}

async function reactivateTab(tab) {
  try {
    // Reloading a discarded tab directly via URL guarantees it un-discards properly
    await chrome.tabs.update(tab.id, { url: tab.url });
  } catch (e) {
    // Tab may have already been closed
  }
}

async function discardAllInSelection(activeTab) {
  const selectedTabs = await chrome.tabs.query({ highlighted: true, currentWindow: true });
  for (const tab of selectedTabs) {
    await toggleTabState(tab, activeTab); // FIXED: Awaited
  }
}

async function discardAllInWindow(activeTab) {
  const tabs = await chrome.tabs.query({ windowId: activeTab.windowId });
  for (const tab of tabs) {
    await toggleTabState(tab, activeTab); // FIXED: Awaited
  }
}

async function discardAllButWindow() {
  const tabs = await chrome.tabs.query({ currentWindow: false });
  for (const tab of tabs) {
    if (!tab.discarded) {
      await suspendTab(tab); // FIXED: Awaited
    }
  }
}




// PREVENT LAST TAB OF ABANDONED WINDOW FROM AUTO-REACTIVATING
// Track windows undergoing tab detachments using a Set
// const windowActiveTabs = new Map();
const detachedWindows = new Set();
const attachedWindows = new Set();

chrome.tabs.onDetached.addListener((tabId, detachInfo) => {
  const windowId = detachInfo.oldWindowId;
  detachedWindows.add(windowId);
  setTimeout(() => detachedWindows.delete(windowId), 500); // Clear lock after 500ms (enough time for Chrome's auto-activation event to pass)
});

chrome.tabs.onAttached.addListener((tabId, attachInfo) => {
  const windowId = attachInfo.newWindowId;
  attachedWindows.add(windowId);
  setTimeout(() => attachedWindows.delete(windowId), 500); // Clear lock after 500ms (enough time for Chrome's auto-activation event to pass)
});



let nextInLine;
const activeTabs = new Map(); 


async function setNext0(windowId){
  const [activeTab] = await chrome.tabs.query({ windowId, active: true });
  activeTabs.set(windowId, [activeTab.id, activeTab.discarded]);  //.set(windowId, activeTab.discarded)
}

chrome.windows.onRemoved.addListener((windowId) => activeTabs.delete(windowId));

async function setNext(windowId){
   try {
    const [activatedTab] = await chrome.tabs.query({ windowId, active: true }); // const activatedTab = await chrome.tabs.get(activeInfo.tabId);
    const otherTabs = (await chrome.tabs.query({ windowId })).filter(t => t.id !== activatedTab?.id);// const otherTabs = (await chrome.tabs.query({windowId: activeInfo.windowId})).filter(t => t.id !== activatedTab.id);
    // if (!activatedTab || !otherTabs) return nextInLine = null;
    if (!activatedTab) return nextInLine = null;
    activeTabs.set(windowId, [activatedTab.id, activatedTab.discarded]); 
    // windowActiveTabs.set(windowId, [activeTab.id, activeTab.discarded]);
    if (!otherTabs) return nextInLine = null;
    const next = activatedTab.openerTabId 
      ? otherTabs.find(t=>t.id===activatedTab.openerTabId)
      : otherTabs[Math.min(activatedTab.index, otherTabs.length - 1)]

    nextInLine = next ? [next, next.discarded] : null
    if (false) console.log(`next: ${next.title.substring(0,10)}`);
  } catch(e){} // Tab/window was closed mid-execution
}
chrome.tabs.onActivated.addListener(async activeInfo => {
  if (detachedWindows.has(activeInfo.windowId)) { // TAB ACTIVATED DUE TO DETACHMENT
    const tab = await chrome.tabs.get(activeInfo.tabId);
    if (tab && tab.id==nextInLine?.[0]?.id && nextInLine[1]) await suspendTab(tab)
  }
  if (attachedWindows.has(activeInfo.windowId)) { // TAB ACTIVATED DUE TO ATTACHMENT
    const activeState = activeTabs.get(activeInfo.windowId);
    if (activeState && activeState[1]) await suspendTab(null, activeState[0])
  }

  setNext(activeInfo.windowId)
});
chrome.windows.onFocusChanged.addListener(windowId =>setNext(windowId));