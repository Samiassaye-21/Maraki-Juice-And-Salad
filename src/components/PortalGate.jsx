import React from 'react';
import {
  ChefHat,
  Crown,
  ClipboardCheck,
  Lock,
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeOff,
  Delete
} from 'lucide-react';

export default function PortalGate({
  mode,
  language,
  setLanguage,
  navigateToSystem,
  portalLockConfig,
  pinInput,
  setPinInput,
  loginError,
  setLoginError,
  showPasswordText,
  setShowPasswordText,
  handlePortalLoginSubmit,
  handleKeypadPress,
  t
}) {
  if (mode === 'portal') {
    const portals = [
      { key: 'chef', title: t.kitchenStation, icon: ChefHat, cta: t.enterKitchen },
      { key: 'owner', title: t.ownerCenter, icon: Crown, cta: t.enterOwner },
      { key: 'reconciliation', title: t.shiftAudit, icon: ClipboardCheck, cta: t.enterShiftAudit }
    ];

    return (
      <div className="min-h-screen bg-neutral-50 text-zinc-950 flex flex-col items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-3xl flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-950">MARAKI</h1>
            <p className="text-xs text-zinc-500">Juice &amp; Salad Operations</p>
          </div>
          <button
            type="button"
            onClick={() => setLanguage(prev => prev === 'en' ? 'am' : 'en')}
            className="h-8 px-3 rounded-md bg-white border border-zinc-200 hover:border-zinc-300 text-xs font-medium text-zinc-700 transition-colors duration-100"
          >
            {language === 'en' ? 'EN / አማ' : 'አማ / EN'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-3xl w-full">
          {portals.map((p) => {
            const Icon = p.icon;
            return (
              <div
                key={p.key}
                onClick={() => navigateToSystem(p.key)}
                className="bg-white border border-zinc-200 hover:border-zinc-300 rounded-lg p-5 cursor-pointer transition-colors duration-100 flex flex-col justify-between gap-6"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-md bg-zinc-100 border border-zinc-200 flex items-center justify-center text-zinc-950">
                      <Icon className="w-4 h-4" strokeWidth={1.5} />
                    </div>
                    <span className="text-[11px] font-medium text-zinc-500 flex items-center gap-1">
                      <Lock className="w-3 h-3" strokeWidth={1.5} />
                      PIN
                    </span>
                  </div>
                  <h2 className="text-base font-semibold tracking-tight text-zinc-950">{p.title}</h2>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigateToSystem(p.key);
                  }}
                  className="w-full h-10 rounded-md bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-medium flex items-center justify-center gap-2 transition-colors duration-100"
                >
                  <span>{p.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (mode === 'lock' && portalLockConfig) {
    const LockStationIcon = portalLockConfig.IconComp;
    return (
      <div className="min-h-screen bg-neutral-50 flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-xs bg-white rounded-lg p-5 border border-zinc-200 space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigateToSystem('portal')}
              className="text-xs font-medium text-zinc-500 hover:text-zinc-950 flex items-center gap-1 transition-colors duration-100"
            >
              <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>{t.backToPortals}</span>
            </button>
            <div className="w-7 h-7 rounded-md bg-zinc-100 border border-zinc-200 flex items-center justify-center text-zinc-950">
              <LockStationIcon className="w-3.5 h-3.5" strokeWidth={1.5} />
            </div>
          </div>

          <div>
            <h2 className="text-lg font-semibold tracking-tight text-zinc-950">{portalLockConfig.title}</h2>
            <p className="text-xs text-zinc-500 mt-0.5">{t.enterPinPrompt}</p>
          </div>

          <form onSubmit={(e) => handlePortalLoginSubmit(e, portalLockConfig.key)} className="space-y-3">
            <div className="relative">
              <input
                type={showPasswordText ? 'text' : 'password'}
                placeholder={portalLockConfig.placeholder}
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  setLoginError(null);
                }}
                className="w-full h-11 bg-zinc-100 border border-zinc-200 focus:border-zinc-950 focus:bg-white rounded-md px-9 text-center font-semibold text-base text-zinc-950 tracking-widest tabular-nums outline-none transition-colors duration-100"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowPasswordText(!showPasswordText)}
                className="absolute right-3 top-3 text-zinc-400 hover:text-zinc-700"
              >
                {showPasswordText ? <EyeOff className="w-4 h-4" strokeWidth={1.5} /> : <Eye className="w-4 h-4" strokeWidth={1.5} />}
              </button>
            </div>

            {loginError && (
              <p className="text-xs text-[#DC2626] bg-[#FEF2F2] py-1.5 px-2.5 rounded-md border border-red-200">
                {loginError}
              </p>
            )}

            <div className="grid grid-cols-3 gap-1.5">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(num => (
                <button
                  key={num}
                  type="button"
                  onClick={() => handleKeypadPress(num.toString())}
                  className="h-12 bg-white hover:bg-zinc-100 text-zinc-950 font-medium text-base tabular-nums rounded-md border border-zinc-200 transition-colors duration-100"
                >
                  {num}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleKeypadPress('clear')}
                className="h-12 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-medium text-xs rounded-md border border-zinc-200"
              >
                {t.clear}
              </button>
              <button
                type="button"
                onClick={() => handleKeypadPress('0')}
                className="h-12 bg-white hover:bg-zinc-100 text-zinc-950 font-medium text-base tabular-nums rounded-md border border-zinc-200"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => handleKeypadPress('backspace')}
                className="h-12 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-md border border-zinc-200 flex items-center justify-center"
              >
                <Delete className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            <button
              type="submit"
              className="w-full h-11 bg-zinc-950 hover:bg-zinc-800 text-white font-medium text-sm rounded-md transition-colors duration-100"
            >
              {portalLockConfig.unlockLabel}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return null;
}
