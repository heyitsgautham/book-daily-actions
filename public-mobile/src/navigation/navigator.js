// Tab + stack navigator with iOS-style transitions
import { tapHaptic } from '../services/util.js';
import { playSfx } from '../services/sfx.js';

const ANIM_MS = 360;

function resetScroll(screen) {
  const s = screen.el.querySelector('.scr-scroll');
  if (s) {
    s.scrollTop = 0;
    s.dispatchEvent(new Event('scroll'));
  }
}

export class Navigator {
  constructor(host, registry, tabs) {
    this.host = host; // element holding screen layers
    this.registry = registry; // name -> (props) => screen instance
    this.tabs = tabs; // ordered tab root names
    this.activeTab = tabs[0];
    this.stacks = {};
    for (const t of tabs) this.stacks[t] = [];
    this.animating = false;
    this.onChange = null; // (activeTab, canGoBack) => void
  }

  _make(name, props) {
    const screen = this.registry[name](props || {});
    const layer = document.createElement('div');
    layer.className = 'screen';
    layer.appendChild(screen.el);
    screen._layer = layer;
    screen._name = name;
    return screen;
  }

  _current() {
    const st = this.stacks[this.activeTab];
    return st[st.length - 1] || null;
  }

  canGoBack() {
    return this.stacks[this.activeTab].length > 1;
  }

  _notify() {
    this.onChange && this.onChange(this.activeTab, this.canGoBack());
  }

  start() {
    for (const t of this.tabs) {
      const s = this._make(t);
      this.stacks[t].push(s);
    }
    const cur = this._current();
    cur._layer.classList.add('is-active');
    this.host.appendChild(cur._layer);
    cur.onShow && cur.onShow();
    resetScroll(cur);
    this._notify();
  }

  switchTab(tab) {
    if (this.animating || tab === this.activeTab) {
      // tapping active tab pops its stack to root
      if (tab === this.activeTab && this.canGoBack()) this.popToRoot();
      return;
    }
    tapHaptic('light');
    playSfx('tab');
    const fromIdx = this.tabs.indexOf(this.activeTab);
    const toIdx = this.tabs.indexOf(tab);
    const dir = toIdx > fromIdx ? 1 : -1;
    const from = this._current();
    this.activeTab = tab;
    const to = this._current();

    this.animating = true;
    to._layer.classList.add('is-active');
    to._layer.style.transform = `translate3d(${dir * 24}px,0,0)`;
    to._layer.style.opacity = '0';
    this.host.appendChild(to._layer);
    to.onShow && to.onShow();
    resetScroll(to);
    this._notify();

    requestAnimationFrame(() => {
      to._layer.classList.add('anim-fade');
      from._layer.classList.add('anim-fade');
      to._layer.style.transform = 'translate3d(0,0,0)';
      to._layer.style.opacity = '1';
      from._layer.style.transform = `translate3d(${-dir * 24}px,0,0)`;
      from._layer.style.opacity = '0';
    });

    setTimeout(() => {
      from._layer.remove();
      from._layer.classList.remove('anim-fade', 'is-active');
      from._layer.style.cssText = '';
      to._layer.classList.remove('anim-fade');
      to._layer.style.cssText = '';
      to._layer.classList.add('is-active');
      this.animating = false;
    }, 240);
  }

  push(name, props) {
    if (this.animating) return;
    tapHaptic('light');
    playSfx('page');
    const from = this._current();
    const to = this._make(name, props);
    this.stacks[this.activeTab].push(to);

    this.animating = true;
    const dim = document.createElement('div');
    dim.className = 'screen-dim';
    from._layer.appendChild(dim);

    to._layer.classList.add('is-active');
    to._layer.style.transform = 'translate3d(100%,0,0)';
    to._layer.style.boxShadow = '-12px 0 32px -8px rgba(0,0,0,.28)';
    this.host.appendChild(to._layer);
    to.onShow && to.onShow();
    resetScroll(to);

    requestAnimationFrame(() => {
      to._layer.classList.add('anim-push');
      from._layer.classList.add('anim-push');
      to._layer.style.transform = 'translate3d(0,0,0)';
      from._layer.style.transform = 'translate3d(-28%,0,0)';
      dim.style.opacity = '1';
    });

    setTimeout(() => {
      from._layer.remove();
      from._layer.classList.remove('anim-push');
      from._layer.style.transform = '';
      to._layer.classList.remove('anim-push');
      to._layer.style.cssText = '';
      to._layer.classList.add('is-active');
      this.animating = false;
      this._notify();
    }, ANIM_MS);
  }

  pop() {
    if (this.animating || !this.canGoBack()) return;
    tapHaptic('light');
    playSfx('tap');
    const st = this.stacks[this.activeTab];
    const from = st.pop();
    const to = st[st.length - 1];

    this.animating = true;
    const dim = to._layer.querySelector('.screen-dim');
    to._layer.classList.add('is-active');
    to._layer.style.transform = 'translate3d(-28%,0,0)';
    this.host.insertBefore(to._layer, from._layer);
    to.onShow && to.onShow();

    requestAnimationFrame(() => {
      to._layer.classList.add('anim-push');
      from._layer.classList.add('anim-push');
      to._layer.style.transform = 'translate3d(0,0,0)';
      from._layer.style.transform = 'translate3d(100%,0,0)';
      if (dim) dim.style.opacity = '0';
    });

    setTimeout(() => {
      from._layer.remove();
      from.onDestroy && from.onDestroy();
      if (dim) dim.remove();
      to._layer.classList.remove('anim-push');
      to._layer.style.cssText = '';
      to._layer.classList.add('is-active');
      this.animating = false;
      this._notify();
    }, ANIM_MS);
  }

  popToRoot() {
    const st = this.stacks[this.activeTab];
    if (st.length <= 1) return;
    while (st.length > 2) {
      const s = st.splice(st.length - 2, 1)[0];
      s.onDestroy && s.onDestroy();
    }
    this.pop();
  }

  // Hardware back: pop stack, else jump to first tab, else signal exit
  handleBack() {
    if (this.animating) return true;
    if (this.canGoBack()) {
      this.pop();
      return true;
    }
    if (this.activeTab !== this.tabs[0]) {
      this.switchTab(this.tabs[0]);
      return true;
    }
    return false;
  }
}
