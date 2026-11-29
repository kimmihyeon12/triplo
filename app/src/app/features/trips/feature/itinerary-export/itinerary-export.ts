import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { UiSelect } from '../../../../shared/ui/select/select';
import { FormsModule } from '@angular/forms';
import { PageBar } from '../../../../core/page-bar';
import { UiButton } from '../../../../shared/ui/button/button';
import { UiField } from '../../../../shared/ui/field/field';
import { UiToast } from '../../../../shared/ui/toast/toast';
import { UiActionBar } from '../../../../shared/ui/action-bar/action-bar';
import { UiCheckbox } from '../../../../shared/ui/checkbox/checkbox';
import { TripEditorStore } from '../../data/trip-editor-store';
import { ItinerarySnapshot } from '../../ui/itinerary-snapshot/itinerary-snapshot';
import {
  itineraryFilename,
  itinerarySections,
  itineraryTicket,
} from '../../util/itinerary-image';
import { renderItineraryPng } from '../../data/itinerary-png';
import { canNativeShareFile, nativeShareFile } from '../../../../core/native-actions';

@Component({
  selector: 'app-itinerary-export',
  templateUrl: './itinerary-export.html',
  imports: [UiSelect, 
    FormsModule,
    UiButton,
    UiField,
    UiCheckbox,
    UiToast,
    ItinerarySnapshot,
    UiActionBar,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ItineraryExport {
  readonly id = input.required<string>();
  readonly store = inject(TripEditorStore);
  readonly date = signal('');
  readonly includeCosts = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  /**
   * Play 앱의 WebView는 blob 파일을 내려받지 못해 저장 버튼이 아무 일도 하지 않았다(2026-11-29).
   * 앱에서는 이미지를 공유 시트로 넘겨 갤러리·파일·메신저 중에서 고르게 한다.
   */
  readonly shareInApp = canNativeShareFile();
  readonly sectionOptions = computed(() => [
    { value: '', label: '전체 일정' },
    ...this.allSections().map((section) => ({ value: section.key, label: section.title })),
  ]);
  readonly allSections = computed(() =>
    this.store.current() ? itinerarySections(this.store.current()!) : [],
  );
  readonly sections = computed(() =>
    this.date() ? this.allSections().filter((s) => s.key === this.date()) : this.allSections(),
  );
  readonly ticket = computed(() => {
    const trip = this.store.current();
    return trip ? itineraryTicket(trip) : null;
  });

  /**
   * 접은 날짜 키. 저장하지 않으므로 화면을 떠나면 전부 펼친 상태로 돌아간다.
   * 미리보기에서 보이는 그대로 이미지에 담긴다.
   */
  readonly collapsed = signal<ReadonlySet<string>>(new Set<string>());
  readonly allCollapsed = computed(() => {
    const keys = this.sections();
    return keys.length > 0 && keys.every((s) => this.collapsed().has(s.key));
  });

  toggleSection(key: string): void {
    const next = new Set(this.collapsed());
    if (!next.delete(key)) next.add(key);
    this.collapsed.set(next);
  }

  toggleAll(): void {
    this.collapsed.set(
      this.allCollapsed() ? new Set<string>() : new Set(this.sections().map((s) => s.key)),
    );
  }

  constructor() {
    const bar = inject(PageBar);
    effect(() => {
      bar.set({ title: '일정 이미지 저장', back: ['/trips', this.id()], action: null });
      void this.store.open(this.id());
    });
  }

  async download(): Promise<void> {
    const trip = this.store.current();
    const ticket = this.ticket();
    if (!trip || !ticket || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const blob = await renderItineraryPng(
        ticket,
        this.sections(),
        this.includeCosts(),
        this.collapsed(),
      );
      const filename = itineraryFilename(trip.title, this.date(), this.allCollapsed());
      if (this.shareInApp) {
        await nativeShareFile(blob, filename, trip.title);
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : '이미지를 저장하지 못했습니다.');
    } finally {
      this.busy.set(false);
    }
  }
}
