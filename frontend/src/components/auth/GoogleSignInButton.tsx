import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { getGoogleAuthConfig, googleLogin, patchConsent } from '../../api/auth';
import { getErrorMessage } from '../../api/client';
import type { AccountType, LoginResponse } from '../../types';
import Spinner from '../ui/Spinner';

type Props = {
  text: 'signin_with' | 'signup_with';
  accountType?: AccountType;
  onAuthenticated: (response: LoginResponse) => void | Promise<void>;
};

let googleScriptPromise: Promise<void> | null = null;

function loadGoogleIdentityServices(): Promise<void> {
  if (window.google?.accounts.id) return Promise.resolve();
  if (!googleScriptPromise) {
    googleScriptPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => {
        if (window.google?.accounts.id) resolve();
        else reject(new Error('Google Identity Services did not initialize.'));
      };
      script.onerror = () => reject(new Error('Could not load Google Sign-In.'));
      document.head.appendChild(script);
    }).catch((error: unknown) => {
      googleScriptPromise = null;
      throw error;
    });
  }
  return googleScriptPromise;
}

export default function GoogleSignInButton({ text, accountType, onAuthenticated }: Props) {
  const buttonRef = useRef<HTMLDivElement>(null);
  const optionsRef = useRef({ accountType, onAuthenticated });
  const processingRef = useRef(false);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable' | 'error'>('loading');
  const [isProcessing, setIsProcessing] = useState(false);
  const [pendingConsent, setPendingConsent] = useState<LoginResponse | null>(null);
  const [consentAccepted, setConsentAccepted] = useState(false);

  optionsRef.current = { accountType, onAuthenticated };

  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      try {
        const config = await getGoogleAuthConfig();
        const clientId = config.data?.clientId;
        if (!config.success || !clientId) {
          if (!cancelled) setStatus('unavailable');
          return;
        }

        await loadGoogleIdentityServices();
        if (cancelled || !buttonRef.current) return;

        const googleIdentity = window.google?.accounts.id;
        if (!googleIdentity) throw new Error('Google Sign-In is unavailable.');

        googleIdentity.initialize({
          client_id: clientId,
          auto_select: false,
          cancel_on_tap_outside: true,
          callback: ({ credential }) => {
            void handleCredential(credential);
          },
        });
        googleIdentity.renderButton(buttonRef.current, {
          theme: 'outline',
          size: 'large',
          text,
          shape: 'rectangular',
          width: Math.min(400, Math.max(220, Math.floor(buttonRef.current.clientWidth))),
        });
        const resizeObserver = new ResizeObserver(() => {
          if (!buttonRef.current || !window.google?.accounts.id) return;
          buttonRef.current.replaceChildren();
          window.google.accounts.id.renderButton(buttonRef.current, {
            theme: 'outline',
            size: 'large',
            text,
            shape: 'rectangular',
            width: Math.min(400, Math.max(220, Math.floor(buttonRef.current.clientWidth))),
          });
        });
        resizeObserver.observe(buttonRef.current);
        (buttonRef.current as HTMLDivElement & { __resizeObserver?: ResizeObserver }).__resizeObserver = resizeObserver;
        setStatus('ready');
      } catch {
        if (!cancelled) setStatus('error');
      }
    }

    void initialize();
    return () => {
      cancelled = true;
      const resizeObserver = (buttonRef.current as (HTMLDivElement & { __resizeObserver?: ResizeObserver }) | null)?.__resizeObserver;
      resizeObserver?.disconnect();
      buttonRef.current?.replaceChildren();
    };
  }, [text]);

  async function handleCredential(credential: string) {
    if (processingRef.current) return;
    processingRef.current = true;
    setIsProcessing(true);
    try {
      const response = await googleLogin(credential, optionsRef.current.accountType);
      if (!response.success || !response.data) {
        throw new Error(response.message || 'Google sign-in failed.');
      }
      if (response.data.requiresConsent) {
        setPendingConsent(response.data);
        setConsentAccepted(false);
        return;
      }
      await optionsRef.current.onAuthenticated(response.data);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      processingRef.current = false;
      setIsProcessing(false);
    }
  }

  async function acceptConsent() {
    if (!pendingConsent || !consentAccepted || processingRef.current) return;
    processingRef.current = true;
    setIsProcessing(true);
    try {
      const response = await patchConsent(pendingConsent.token);
      if (!response.success) throw new Error(response.message || 'Could not save your consent.');
      await optionsRef.current.onAuthenticated(pendingConsent);
      setPendingConsent(null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      processingRef.current = false;
      setIsProcessing(false);
    }
  }

  return (
    <>
      <div className="mt-5">
        <div className="relative mb-4 flex items-center">
          <div className="flex-grow border-t border-gray-200" />
          <span className="mx-3 flex-shrink text-xs text-gray-500">or continue with</span>
          <div className="flex-grow border-t border-gray-200" />
        </div>
        <div ref={buttonRef} className="flex min-h-11 w-full max-w-full justify-center overflow-hidden" aria-busy={isProcessing} />
        {status === 'loading' && (
          <p className="mt-2 text-center text-xs text-gray-500">Loading Google Sign-In...</p>
        )}
        {status === 'unavailable' && (
          <p className="mt-2 text-center text-xs text-gray-500">Google Sign-In is not configured.</p>
        )}
        {status === 'error' && (
          <p className="mt-2 text-center text-xs text-red-600">
            Google Sign-In could not load. Please use email and password.
          </p>
        )}
        {isProcessing && (
          <p className="mt-2 flex items-center justify-center gap-2 text-xs text-gray-500" role="status">
            <Spinner size="sm" />
            {pendingConsent ? 'Saving your consent...' : 'Signing in with Google...'}
          </p>
        )}
      </div>

      {pendingConsent && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="google-consent-title"
            className="max-h-[100dvh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-xl sm:rounded-xl sm:p-6"
          >
            <h2 id="google-consent-title" className="text-lg font-semibold text-gray-900">
              Accept the programme terms
            </h2>
            <p className="mt-2 text-sm text-gray-600">
              Please accept the privacy notice and programme terms to finish creating your account.
            </p>
            <label className="mt-4 flex items-start gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={consentAccepted}
                onChange={(event) => setConsentAccepted(event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-gray-300 text-[#0f2942] focus:ring-[#0f2942]"
              />
              <span>I accept the privacy notice and programme terms.</span>
            </label>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                className="btn-secondary"
                disabled={isProcessing}
                onClick={() => setPendingConsent(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={!consentAccepted || isProcessing}
                onClick={() => void acceptConsent()}
              >
                {isProcessing ? <Spinner size="sm" className="text-white" /> : 'Accept and continue'}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
