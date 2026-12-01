// DOM HUD wiring: meters, inventory, prompts, title/death screens, toasts.
import { clamp } from './rng.js';

export function createHud() {
  const $ = (id) => document.getElementById(id);
  const el = {
    hud: $('hud'), dayLine: $('day-line'), objective: $('objective'),
    health: $('m-health'), hunger: $('m-hunger'), warmth: $('m-warmth'), stamina: $('m-stamina'),
    inv: $('inv'), prompt: $('prompt'), cross: $('crosshair'),
    title: $('title-screen'), death: $('death-screen'), deathDays: $('death-days'),
    toast: $('toast'), hurt: $('hurt'), hitmark: $('hitmark'),
  };
  let toastT = 0;
  const api = {
    el,
    showTitle(v) { el.title.style.display = v ? 'flex' : 'none'; el.hud.style.visibility = v ? 'hidden' : 'visible'; },
    showDeath(days) { el.deathDays.textContent = days; el.death.style.display = 'flex'; },
    toast(msg, sec = 2.2) { el.toast.textContent = msg; el.toast.style.opacity = 1; toastT = sec; },
    update(dt, S, prompt, aiming) {
      if (toastT > 0) { toastT -= dt; if (toastT <= 0) el.toast.style.opacity = 0; }
      const ph = S.phase || { nightMix: 0 };
      el.dayLine.innerHTML = 'DAY ' + S.day + ' <span class="tod">' + (ph.nightMix > 0.5 ? '☾' : '☀') + '</span>';
      el.objective.textContent = S.objective;
      const set = (bar, v) => { bar.style.width = clamp(v, 0, 100) + '%'; bar.parentElement.classList.toggle('low', v < 26); };
      set(el.health, S.health); set(el.hunger, S.hunger); set(el.warmth, S.warmth); set(el.stamina, S.stamina);
      const inv = S.inv;
      el.inv.innerHTML =
        `<span class="chip">🪵 <b>${inv.wood}</b> Wood</span>` +
        `<span class="chip">🪨 <b>${inv.stone}</b> Stone</span>` +
        `<span class="chip">🫐 <b>${inv.berries}</b> Berries</span>` +
        `<span class="chip">🥩 <b>${inv.raw}</b> Raw meat</span>` +
        `<span class="chip">🍖 <b>${inv.cooked}</b> Cooked</span>` +
        `<span class="chip">🏹 <b>${inv.arrows}</b> Arrows</span>`;
      el.prompt.innerHTML = prompt ? `<span class="key">E</span> ${prompt.label}` : '';
      el.cross.style.transform = `translate(-50%,-50%) scale(${1 + aiming * 0.6})`;
      el.cross.style.opacity = aiming > 0.05 || S.started ? 0.9 : 0.35;
      el.hurt.style.opacity = (S.hurtFlash || 0) * 0.55;
      el.hitmark.style.opacity = (S.hitFlash || 0);
    },
  };
  return api;
}
