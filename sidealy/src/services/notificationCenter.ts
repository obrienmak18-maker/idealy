import { useEffect, useState } from "react";
import type { Artifact, Message } from "../types";
const READ_STORAGE_KEY = "idealy.notification-center.read.v1";
const UPDATED_EVENT = "idealy:notifications-updated";
export type NotificationKind = "deliverable" | "mission-ready" | "mission-attention";
export interface NotificationEntry { id:string; kind:NotificationKind; createdAt:number; conversationId:string; artifactId?:string; }
function readIds():Set<string>{
  if(typeof window==="undefined") return new Set();
  try { const raw:unknown=JSON.parse(window.localStorage.getItem(READ_STORAGE_KEY)??"[]"); return new Set(Array.isArray(raw)?raw.filter((v):v is string=>typeof v==="string"):[]); }
  catch { return new Set(); }
}
function writeIds(ids:Set<string>):void{
  if(typeof window==="undefined") return;
  try { window.localStorage.setItem(READ_STORAGE_KEY,JSON.stringify([...ids].slice(-250))); window.dispatchEvent(new Event(UPDATED_EVENT)); } catch { /* Browser storage is optional. */ }
}
export function buildNotificationEntries(messages:Message[],artifacts:Artifact[]):NotificationEntry[]{
  const entries:NotificationEntry[]=artifacts.map(a=>({id:`artifact:${a.id}`,kind:"deliverable",createdAt:a.createdAt,conversationId:a.conversationId,artifactId:a.id}));
  for(const m of messages){
    if(m.role!=="assistant"||!m.mission) continue;
    if(m.mission.status==="ready") entries.push({id:`mission:${m.mission.id}:ready`,kind:"mission-ready",createdAt:m.createdAt,conversationId:m.conversationId});
    else if(m.mission.status==="needs-fix") entries.push({id:`mission:${m.mission.id}:attention`,kind:"mission-attention",createdAt:m.createdAt,conversationId:m.conversationId});
  }
  return entries.filter(e=>Number.isFinite(e.createdAt)&&e.conversationId).sort((a,b)=>b.createdAt-a.createdAt).slice(0,40);
}
export function isNotificationRead(id:string):boolean{return readIds().has(id);}
export function markNotificationRead(id:string):void{const ids=readIds();ids.add(id);writeIds(ids);}
export function markNotificationsRead(values:string[]):void{if(!values.length)return;const ids=readIds();values.forEach(v=>ids.add(v));writeIds(ids);}
export function getUnreadNotificationCount(messages:Message[],artifacts:Artifact[]):number{const read=readIds();return buildNotificationEntries(messages,artifacts).filter(e=>!read.has(e.id)).length;}
export function useUnreadNotificationCount(messages:Message[],artifacts:Artifact[]):number{
  const [count,setCount]=useState(0);
  useEffect(()=>{const refresh=()=>setCount(getUnreadNotificationCount(messages,artifacts));refresh();window.addEventListener(UPDATED_EVENT,refresh);window.addEventListener("storage",refresh);return()=>{window.removeEventListener(UPDATED_EVENT,refresh);window.removeEventListener("storage",refresh);};},[messages,artifacts]);
  return count;
}