import * as React from 'react';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import * as SliderPrimitive from '@radix-ui/react-slider';
import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';
import { motion, useReducedMotion } from 'motion/react';

export function Surface({children,className='',...props}:React.HTMLAttributes<HTMLDivElement>){return <div className={`am-surface ${className}`} {...props}>{children}</div>}
export function Hairline({className=''}:{className?:string}){return <div aria-hidden="true" className={`am-hairline ${className}`}/>}
type ButtonProps=React.ButtonHTMLAttributes<HTMLButtonElement>&{tone?:'primary'|'quiet'|'danger';size?:'sm'|'md'};
export function Button({tone='quiet',size='md',className='',...props}:ButtonProps){return <button className={`am-button am-button--${tone} am-button--${size} ${className}`} {...props}/>}
export function Chip({children,tone='neutral'}:{children:React.ReactNode;tone?:'neutral'|'observed'|'suspected'|'recommended'}){return <span className={`am-chip am-chip--${tone}`}>{children}</span>}
export function Kbd({children}:{children:React.ReactNode}){return <kbd className="am-kbd">{children}</kbd>}
export function Tooltip({children,content}:{children:React.ReactNode;content:React.ReactNode}){return <TooltipPrimitive.Provider delayDuration={200}><TooltipPrimitive.Root><TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger><TooltipPrimitive.Portal><TooltipPrimitive.Content className="am-tooltip" sideOffset={6}>{content}<TooltipPrimitive.Arrow className="am-arrow"/></TooltipPrimitive.Content></TooltipPrimitive.Portal></TooltipPrimitive.Root></TooltipPrimitive.Provider>}
export const Popover=PopoverPrimitive.Root;
export const PopoverTrigger=PopoverPrimitive.Trigger;
export function PopoverContent(props:React.ComponentProps<typeof PopoverPrimitive.Content>){return <PopoverPrimitive.Portal><PopoverPrimitive.Content {...props} className={`am-popover ${props.className||''}`}/></PopoverPrimitive.Portal>}
export const Dialog=DialogPrimitive.Root;
export const DialogTrigger=DialogPrimitive.Trigger;
export function DialogContent({children,...props}:React.ComponentProps<typeof DialogPrimitive.Content>){return <DialogPrimitive.Portal><DialogPrimitive.Overlay className="am-overlay"/><DialogPrimitive.Content {...props} className={`am-dialog ${props.className||''}`}>{children}<DialogPrimitive.Close className="am-dialog-close" aria-label="Close">×</DialogPrimitive.Close></DialogPrimitive.Content></DialogPrimitive.Portal>}
export const Tabs=TabsPrimitive.Root;
export const TabsList=({children,...p}:React.ComponentProps<typeof TabsPrimitive.List>)=><TabsPrimitive.List {...p} className={`am-tabs-list ${p.className||''}`}>{children}</TabsPrimitive.List>;
export const TabsTrigger=({children,...p}:React.ComponentProps<typeof TabsPrimitive.Trigger>)=><TabsPrimitive.Trigger {...p} className={`am-tabs-trigger ${p.className||''}`}>{children}</TabsPrimitive.Trigger>;
export const TabsContent=TabsPrimitive.Content;
export function Switch({label,...props}:React.ComponentProps<typeof SwitchPrimitive.Root>&{label?:string}){const labelId=React.useId();return <div className="am-switch-row">{label&&<span id={labelId}>{label}</span>}<SwitchPrimitive.Root {...props} aria-labelledby={props['aria-labelledby']??(label?labelId:undefined)} className={`am-switch ${props.className||''}`}><SwitchPrimitive.Thumb className="am-switch-thumb"/></SwitchPrimitive.Root></div>}
export function Slider(props:React.ComponentProps<typeof SliderPrimitive.Root>){return <SliderPrimitive.Root {...props} className={`am-slider ${props.className||''}`}><SliderPrimitive.Track className="am-slider-track"><SliderPrimitive.Range className="am-slider-range"/></SliderPrimitive.Track><SliderPrimitive.Thumb className="am-slider-thumb" aria-label="Value"/></SliderPrimitive.Root>}
export function Input(props:React.InputHTMLAttributes<HTMLInputElement>){return <input {...props} className={`am-input ${props.className||''}`}/>}
export function Menu({children}:{children:React.ReactNode}){return <DropdownMenuPrimitive.Root><DropdownMenuPrimitive.Trigger asChild>{children}</DropdownMenuPrimitive.Trigger><DropdownMenuPrimitive.Portal><DropdownMenuPrimitive.Content className="am-menu" sideOffset={6}><DropdownMenuPrimitive.Item className="am-menu-item">Open</DropdownMenuPrimitive.Item><DropdownMenuPrimitive.Item className="am-menu-item">Duplicate</DropdownMenuPrimitive.Item><DropdownMenuPrimitive.Separator className="am-menu-separator"/><DropdownMenuPrimitive.Item className="am-menu-item" disabled>Disabled item</DropdownMenuPrimitive.Item></DropdownMenuPrimitive.Content></DropdownMenuPrimitive.Portal></DropdownMenuPrimitive.Root>}

export type InkState='confirmed'|'known'|'observed'|'suspected'|'recommended';
export function Ink({state,children}:{state:InkState;children:React.ReactNode}){const glyph:Record<InkState,string>={confirmed:'✓',known:'○',observed:'▤',suspected:'?',recommended:'›'};return <span className={`am-ink am-ink--${state}`}><span aria-hidden="true">{glyph[state]}</span> {children}</span>}
export function HoldButton({onApprove,label='Hold to approve',holdMs=600}:{onApprove:()=>void;label?:string;holdMs?:number}){const [progress,setProgress]=React.useState(0);const timer=React.useRef<number|undefined>(undefined);const start=()=>{const began=performance.now();const tick=()=>{const p=Math.min(1,(performance.now()-began)/holdMs);setProgress(p);if(p<1)timer.current=requestAnimationFrame(tick);else onApprove()};timer.current=requestAnimationFrame(tick)};const stop=()=>{if(timer.current)cancelAnimationFrame(timer.current);setProgress(0)};return <button className="am-hold" onPointerDown={start} onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop} onBlur={stop} onKeyDown={e=>{if(e.key===' '){e.preventDefault();start()}}} onKeyUp={e=>{if(e.key===' '){e.preventDefault();stop()}}} aria-label={label}><span style={{transform:`scaleX(${progress})`}}/>{label}</button>}
export function ThreadLine({active=false}:{active?:boolean}){const reduce=useReducedMotion();return <svg className="am-thread" viewBox="0 0 240 34" role="img" aria-label="Connected thread"><path d="M4 17 C58 17 54 4 120 17 S182 30 236 17" fill="none" stroke="var(--am-accent-500)" strokeWidth="1.5" strokeDasharray={active?'none':'4 5'}><animate attributeName="stroke-dashoffset" from="0" to="-36" dur="1.8s" repeatCount={reduce?'0':'indefinite'}/></path></svg>}
export function Orb({pulse=true}:{pulse?:boolean}){const reduce=useReducedMotion();return <motion.span className="am-orb" animate={pulse&&!reduce?{scale:[1,1.08,1],opacity:[.8,1,.8]}:{scale:1,opacity:1}} transition={{duration:2,repeat: pulse&&!reduce?Infinity:0}} role="img" aria-label="System status"/>}
export type ZoomMode='dot'|'capsule'|'card'|'detail';
export function ZoomCard({mode='card',title='A focused intention',description='A meaningful next step',progress=.62}:{mode?:ZoomMode;title?:string;description?:string;progress?:number}){return <Surface className={`am-zoom am-zoom--${mode}`}>{mode==='dot'?<Orb pulse={false}/>:<><strong>{title}</strong>{mode!=='capsule'&&<p>{description}</p>}{mode==='detail'&&<div className="am-progress"><span style={{width:`${Math.round(progress*100)}%`}}/></div>}</>}</Surface>}
