export type MetricKey = 'steps' | 'reading' | 'video' | 'screen';
export type Source = 'system' | 'manual' | 'demo';
export interface Metric { value: number; available: boolean; source: Source; capturedAt: number }
export interface DayRecord { date: string; steps: Metric; reading: Metric; video: Metric; screen: Metric; feeds: number }
export interface Point { latitude: number; longitude: number; accuracy: number }
export interface Travel { home: Point | null; candidate: Point | null; lastDate: string; stableDays: number; traveling: boolean }
export interface Plan { id: string; text: string; deadline: number; createdAt: number }
export type TimerPhase = 'idle' | 'running' | 'paused' | 'finished';
export interface Countdown { id: string; phase: TimerPhase; duration: number; remaining: number; deadline: number; notified: boolean; reminderId: number }
export interface Settings { sound: boolean; music: boolean; animation: boolean; nickname: string }
export interface State { version: number; epoch: number; days: DayRecord[]; travel: Travel; plans: Plan[]; timer: Countdown; settings: Settings; lastReminder: number }
export interface Appearance { legs: number; glasses: number; neck: number; eyes: number; belly: number; traveling: boolean }
export function sanitizeAppearance(a:Appearance):Appearance {
  const value=(v:number):number=>Number.isFinite(v)?clamp(v,0,1):0;
  return {legs:value(a.legs),glasses:value(a.glasses),neck:value(a.neck),eyes:value(a.eyes),belly:value(a.belly),traveling:a.traveling===true};
}
export function clamp(n: number, min: number, max: number): number { return Math.max(min, Math.min(max, n)); }
export function dateKey(time: number): string { const d = new Date(time); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
export function dayIndex(key: string): number { const p = key.split('-').map(Number); return Math.floor(Date.UTC(p[0], p[1]-1, p[2])/86400000); }
export function missing(): Metric { return {value: 0, available: false, source: 'manual', capturedAt: 0}; }
export function emptyDay(date: string): DayRecord { return {date, steps: missing(), reading: missing(), video: missing(), screen: missing(), feeds: 0}; }
export function newTravel(): Travel { return {home: null, candidate: null, lastDate: '', stableDays: 0, traveling: false}; }
export function newTimer(): Countdown { return {id:'', phase:'idle', duration:0, remaining:0, deadline:0, notified:false, reminderId:-1}; }
export function newState(now: number): State { return {version:1, epoch:now, days:[], travel:newTravel(), plans:[], timer:newTimer(), settings:{sound:true,music:false,animation:true,nickname:'团团'},lastReminder:0}; }

