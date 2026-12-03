import React,{useEffect,useState} from 'react';
import {useData,useApiMutation,useLocale} from './state/hooks.js';
import {Link} from './navigation.jsx';
import {errorText} from './data.js';
import {Notice,t} from './ui.jsx';
export default function RecoveryPages({mode}){
  useLocale();const capabilities=useData('/auth/capabilities'),mutation=useApiMutation();
  const [token]=useState(()=>new URLSearchParams(location.hash.slice(1)).get('token')||'');
  const [error,setError]=useState(''),[done,setDone]=useState(false);
  useEffect(()=>{if(location.hash)history.replaceState(history.state,'',location.pathname+location.search);},[]);
  async function submit(event){event.preventDefault();const form=new FormData(event.currentTarget);setError('');
    if(mode==='reset'&&form.get('newPassword')!==form.get('confirmation')){setError(t('The new passwords do not match.','नए पासवर्ड मेल नहीं खाते।'));return;}
    const path=mode==='forgot'?'/auth/password/forgot':mode==='reset'?'/auth/password/reset':'/auth/email/verify';
    const body=mode==='forgot'?{email:form.get('email')}:mode==='reset'?{token,newPassword:form.get('newPassword')}:{token};
    try{await mutation.mutateAsync({path,body});setDone(true);}catch(e){setError(errorText(e));}
  }
  const title=mode==='forgot'?t('Recover your account','खाता पुनः प्राप्त करें'):mode==='reset'?t('Choose a new password','नया पासवर्ड चुनें'):t('Verify your email','ईमेल सत्यापित करें');
  return <section className="accountPage"><Link className="back" href="/login">← {t('Sign in','प्रवेश करें')}</Link><h1>{title}</h1>
    {done?<div role="status"><p>{mode==='forgot'?t('If an active account uses that email, check your inbox and spam for a recovery link. If it does not arrive, try again later.','यदि इस ईमेल से सक्रिय खाता है, तो इनबॉक्स और स्पैम में लिंक देखें। न आने पर बाद में फिर कोशिश करें।'):mode==='reset'?t('Password updated. All previous sessions have ended. Sign in with your new password.','पासवर्ड बदल गया और पुराने सत्र समाप्त हो गए। नए पासवर्ड से प्रवेश करें।'):t('Your email has been verified.','आपका ईमेल सत्यापित हो गया।')}</p><Link href={mode==='verify'?'/account':'/login'}>{mode==='verify'?t('Account settings','खाते की सेटिंग'):t('Return to sign in','प्रवेश पर वापस जाएँ')}</Link></div>
    :mode==='forgot'&&!capabilities.data?<Notice state={capabilities}/>
    :mode==='forgot'&&!capabilities.data.passwordRecovery?<p className="quiet">{t('Email recovery is not enabled for this pilot. Ask the CivicFix project owner to help recover access.','इस पायलट में ईमेल पुनर्प्राप्ति सक्रिय नहीं है। प्रवेश के लिए CivicFix परियोजना स्वामी से संपर्क करें।')}</p>
    :mode!=='forgot'&&!token?<p role="alert">{t('Open the complete link from your email. If it expired, request a new one.','अपने ईमेल का पूरा लिंक खोलें। समय सीमा समाप्त होने पर नया लिंक माँगें।')}</p>
    :<form onSubmit={submit}>{mode==='forgot'?<label>{t('Email address','ईमेल पता')}<input name="email" type="email" autoComplete="email" maxLength={254} required/></label>:mode==='reset'?<><label>{t('New password','नया पासवर्ड')}<input name="newPassword" type="password" autoComplete="new-password" minLength={8} maxLength={128} required/></label><label>{t('Confirm new password','नया पासवर्ड फिर लिखें')}<input name="confirmation" type="password" autoComplete="new-password" minLength={8} maxLength={128} required/></label></>:<p>{t('Confirm that this is your email address.','पुष्टि करें कि यह आपका ईमेल पता है।')}</p>}
      <button className="primary" disabled={mutation.isPending}>{mutation.isPending?t('Please wait…','प्रतीक्षा करें…'):mode==='forgot'?t('Send recovery link','पुनर्प्राप्ति लिंक भेजें'):mode==='reset'?t('Reset password','पासवर्ड रीसेट करें'):t('Verify email','ईमेल सत्यापित करें')}</button></form>}
    {error&&<p className="error" role="alert">{error}</p>}
  </section>;
}
