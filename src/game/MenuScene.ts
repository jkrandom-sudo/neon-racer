import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from '../config';
import { TRACKS } from '../core/tracks';
import { t } from './i18n';
import { bindKeys, KEY, onKeys, type KeyMap } from './keyboard';
import { CJK_FONT, MenuList, menuBackground, neonTitle, type MenuItem } from './menuKit';
import { services } from './services';
import { playSfx, refreshVolumes, startMusic } from '../audio/audio';

type Mode = 'main' | 'settings' | 'howto';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('MenuScene');
  }

  private static startMode: Mode = 'main';
  private keys!: KeyMap;
  private list: MenuList | null = null;
  private bg!: (delta: number) => void;
  private mode: Mode = 'main';
  private extras: Phaser.GameObjects.GameObject[] = [];
  private restart = false;
  private disposeKeys!: () => void;

  create(): void {
    this.mode = MenuScene.startMode;
    MenuScene.startMode = 'main';
    this.restart = false;
    this.keys = bindKeys(this);
    this.bg = menuBackground(this, TRACKS[services.selection.track].id);
    startMusic();
    this.disposeKeys = onKeys(this, (code) => {
      if (this.mode === 'howto' && (code === KEY.ENTER || code === KEY.SPACE || code === KEY.ESC)) this.show('main');
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.disposeKeys());
    this.show(this.mode);
  }

  update(_time: number, delta: number): void {
    this.bg(delta);
    if (this.restart) {
      this.scene.restart();
      return;
    }
  }

  private show(mode: Mode): void {
    this.mode = mode;
    this.list?.destroy();
    this.list = null;
    for (const o of this.extras) o.destroy();
    this.extras = [];
    if (mode === 'main') {
      this.extras.push(neonTitle(this, VIEW_W / 2, 170, 'NEON RACER', 96));
      this.extras.push(this.add.text(VIEW_W / 2, 250, t('menu.subtitle'), { fontFamily: CJK_FONT, fontSize: '30px', color: '#ff2a85' }).setOrigin(0.5, 0.5));
      this.list = new MenuList(
        this,
        VIEW_W / 2,
        380,
        [
          { text: () => t('menu.start'), action: () => this.scene.start('GarageScene') },
          { text: () => t('menu.settings'), action: () => this.show('settings') },
          { text: () => t('menu.howto'), action: () => this.show('howto') },
        ],
        () => undefined,
        54,
        '30px',
        { move: () => playSfx('move'), select: () => playSfx('select'), back: () => playSfx('back') },
      );
    } else if (mode === 'settings') {
      this.extras.push(neonTitle(this, VIEW_W / 2, 150, t('settings.title'), 64));
      const s = services.settings;
      const onOff = (on: boolean): string => (on ? t('settings.on') : t('settings.off'));
      const toggle = (key: 'music' | 'sfx' | 'bloom') => (): void => {
        s.set({ [key]: !s.get()[key] });
      };
      const items: MenuItem[] = [
        {
          text: () => `${t('settings.language')}    ◀ ${s.get().lang === 'zh' ? '中文' : 'English'} ▶`,
          action: () => this.setLang(s.get().lang === 'zh' ? 'en' : 'zh'),
          adjust: () => this.setLang(s.get().lang === 'zh' ? 'en' : 'zh'),
        },
        {
          text: () => `${t('settings.volume')}    ◀ ${s.get().volume} ▶`,
          action: () => undefined,
          adjust: (dir) => s.set({ volume: Math.min(10, Math.max(0, s.get().volume + dir)) }),
        },
        { text: () => `${t('settings.music')}    ◀ ${onOff(s.get().music)} ▶`, action: toggle('music'), adjust: toggle('music') },
        { text: () => `${t('settings.sfx')}    ◀ ${onOff(s.get().sfx)} ▶`, action: toggle('sfx'), adjust: toggle('sfx') },
        { text: () => `${t('settings.bloom')}    ◀ ${onOff(s.get().bloom)} ▶`, action: toggle('bloom'), adjust: toggle('bloom') },
        { text: () => t('settings.back'), action: () => this.show('main') },
      ];
      this.list = new MenuList(this, VIEW_W / 2, 290, items, () => this.show('main'), 58, '28px', {
        move: () => playSfx('move'),
        select: () => {
          playSfx('select');
          refreshVolumes();
        },
        back: () => playSfx('back'),
      });
    } else {
      this.extras.push(neonTitle(this, VIEW_W / 2, 150, t('howto.title'), 64));
      const lines = ['howto.goal', 'howto.drive', 'howto.drift', 'howto.nitro', 'howto.pause'] as const;
      lines.forEach((key, i) => {
        this.extras.push(
          this.add.text(VIEW_W / 2, 290 + i * 56, t(key), { fontFamily: CJK_FONT, fontSize: '24px', color: '#e2e8f0' }).setOrigin(0.5, 0.5),
        );
      });
      this.extras.push(this.add.text(VIEW_W / 2, 620, t('howto.back'), { fontFamily: CJK_FONT, fontSize: '18px', color: '#94a3b8' }).setOrigin(0.5, 0.5));
    }
  }

  /** Switching language rebuilds the scene; come back to the settings screen afterwards. */
  private setLang(lang: 'zh' | 'en'): void {
    if (services.settings.get().lang === lang) return;
    services.settings.set({ lang });
    MenuScene.startMode = 'settings';
    this.restart = true;
  }
}
