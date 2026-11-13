// Content scripts receive only the values explicitly selected in the popup.
async function restrictStorage(){await chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'})}
chrome.runtime.onInstalled.addListener(()=>void restrictStorage());
chrome.runtime.onStartup.addListener(()=>void restrictStorage());
void restrictStorage();
