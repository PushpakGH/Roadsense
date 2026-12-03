import React,{useEffect,useRef} from 'react';
import {UserRound,LogOut} from 'lucide-react';
import {Link} from './navigation.jsx';
import {t} from './ui.jsx';
export default function AccountMenu({user,onLogout,busy}){
 const menu=useRef();
 useEffect(()=>{
  const close=event=>{if(!menu.current?.contains(event.target))menu.current?.removeAttribute('open');};
  document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close);
 },[]);
 return <details className="accountMenu" ref={menu} onKeyDown={event=>{if(event.key==='Escape'){menu.current.removeAttribute('open');menu.current.querySelector('summary').focus();}}}>
  <summary aria-label={t('Account menu','खाते का मेन्यू')} title={t('Account menu','खाते का मेन्यू')}><UserRound size={18}/><span className="accountName">{user.displayName?.split(' ')[0]}</span></summary>
  <div className="accountPanel"><Link href="/account" onClick={()=>menu.current.removeAttribute('open')}>{t('Account settings','खाते की सेटिंग')}</Link><button aria-label="Sign out" disabled={busy} onClick={()=>{menu.current.removeAttribute('open');onLogout();}}><LogOut size={16}/>{t('Sign out','साइन आउट करें')}</button></div>
 </details>;
}
