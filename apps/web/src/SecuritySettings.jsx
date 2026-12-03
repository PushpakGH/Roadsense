import React,{useState} from 'react';
import {useApiMutation,useData,useLocale,useSession} from './state/hooks.js';
import {errorText,demo} from './data.js';
import {Link,navigate} from './navigation.jsx';
import {Heading,Notice,t} from './ui.jsx';

export default function SecuritySettings(){
  useLocale();const session=useSession(),capabilities=useData('/auth/capabilities'),mutation=useApiMutation();
  const [error,setError]=useState(''),[message,setMessage]=useState(''),[feedbackFor,setFeedbackFor]=useState('');const user=session.data?.user;
  async function change(event){
    event.preventDefault();const form=event.currentTarget,data=new FormData(form);setFeedbackFor('password');setError('');setMessage('');
    if(data.get('newPassword')!==data.get('confirmation')){setError(t('The new passwords do not match.','नए पासवर्ड मेल नहीं खाते।'));return;}
    try{await mutation.mutateAsync({path:'/auth/password',body:{currentPassword:data.get('currentPassword'),newPassword:data.get('newPassword')}});form.reset();setMessage(t('Password updated. Other sessions have been signed out.','पासवर्ड बदल गया। अन्य डिवाइस से प्रवेश समाप्त कर दिया गया है।'));}
    catch(e){setError(errorText(e));}
  }
  async function act(path){setFeedbackFor(path==='/auth/logout-all'?'sessions':'email');setError('');setMessage('');try{await mutation.mutateAsync({path,body:{}});if(path==='/auth/logout-all')await navigate('/login');else setMessage(t('Verification email requested. Check your inbox.','सत्यापन ईमेल का अनुरोध किया गया। अपना इनबॉक्स देखें।'));}catch(e){setError(errorText(e));}}
  const feedback=<>{error&&<p className="error" role="alert">{error}</p>}{message&&<p className="successMessage" role="status">{message}</p>}</>;
  return <div className="securityPage">
    <Link className="back" href={user?.role==='officer'?'/officer':'/my-reports'}>← {t('My workspace','मेरा कार्यस्थल')}</Link>
    <Heading title={t('Account & security','खाता और सुरक्षा')}/>
    {demo?<p className="quiet">{t('Security settings require the real API preview.','सुरक्षा सेटिंग के लिए वास्तविक API पूर्वावलोकन आवश्यक है।')}</p>:<>
      <section><h2>{t('Your sign-in email','आपका प्रवेश ईमेल')}</h2><p className="accountEmail">{user?.email}</p><p className="quiet">{user?.emailVerified?t('Email verified','ईमेल सत्यापित'):t('Email not verified','ईमेल सत्यापित नहीं है')}</p>
        {capabilities.isPending?<p role="status">{t("Checking email settings…","ईमेल सेटिंग जाँच रहे हैं…")}</p>:capabilities.error?<Notice state={capabilities}/>:!user?.emailVerified&&capabilities.data?.emailVerification?<button disabled={mutation.isPending} onClick={()=>act('/auth/email/request')}>{t('Send verification email','सत्यापन ईमेल भेजें')}</button>:!user?.emailVerified&&<p className="quiet">{t('Email delivery is not configured for this pilot.','इस पायलट में ईमेल भेजने की व्यवस्था अभी कॉन्फ़िगर नहीं है।')}</p>}
        {feedbackFor==='email'&&feedback}
      </section>
      <section><h2>{t('Change password','पासवर्ड बदलें')}</h2><p className="quiet">{t('Use at least 8 characters. Changing your password signs out your other devices.','कम से कम 8 अक्षर रखें। पासवर्ड बदलने पर अन्य डिवाइस से प्रवेश समाप्त हो जाएगा।')}</p>
        <form onSubmit={change}><input type="text" name="username" autoComplete="username" value={user?.email||''} readOnly hidden/><label>{t('Current password','वर्तमान पासवर्ड')}<input name="currentPassword" type="password" autoComplete="current-password" maxLength={128} required/></label><label>{t('New password','नया पासवर्ड')}<input name="newPassword" type="password" autoComplete="new-password" minLength={8} maxLength={128} required/></label><label>{t('Confirm new password','नया पासवर्ड फिर लिखें')}<input name="confirmation" type="password" autoComplete="new-password" minLength={8} maxLength={128} required/></label><button className="primary" disabled={mutation.isPending}>{mutation.isPending?t('Updating…','बदल रहे हैं…'):t('Update password','पासवर्ड अपडेट करें')}</button></form>{feedbackFor==='password'&&feedback}
      </section>
      <section><h2>{t('Device access','डिवाइस का प्रवेश')}</h2><p className="quiet">{t('End every active session, including this one. You can sign back in with your password.','इस डिवाइस सहित सभी सक्रिय सत्र समाप्त करें। पासवर्ड से फिर प्रवेश कर सकते हैं।')}</p><button disabled={mutation.isPending} onClick={()=>act('/auth/logout-all')}>{t('Sign out on every device','सभी डिवाइस से साइन आउट करें')}</button>{feedbackFor==='sessions'&&feedback}</section>
    </>}
  </div>;
}
