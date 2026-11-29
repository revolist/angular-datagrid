import {
  Component,
  ContentChildren,
  ElementRef,
  HostListener,
  Inject,
  Injectable,
  Input,
  Optional,
  PLATFORM_ID,
  QueryList,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { RevoGrid } from './components';
import type {
  AfterContentInit,
  AfterViewInit,
  OnChanges,
  OnDestroy,
} from '@angular/core';
import { mountGridControl } from '@revolist/revogrid';
import type { GridControlMount } from '@revolist/revogrid';

@Injectable()
export class GridControlsScope implements OnDestroy {
  grid: HTMLRevoGridElement | null = null;
  private candidates: HTMLRevoGridElement[] = [];
  private ready = new WeakSet<HTMLRevoGridElement>();
  private listeners = new Set<() => void>();
  private destroyed = false;

  setCandidates(grids: HTMLRevoGridElement[]): void {
    if (this.destroyed) {
      return;
    }
    this.candidates = grids;
    this.reconcile();
  }

  markReady(grid: HTMLRevoGridElement): void {
    if (this.destroyed) {
      return;
    }
    this.ready.add(grid);
    this.reconcile();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.candidates = [];
    this.setGrid(null);
    this.listeners.clear();
  }

  private reconcile(): void {
    if (this.candidates.length > 1) {
      this.setGrid(null);
      throw new Error(
        'A grid controls scope supports only one grid; use a separate provider for each grid.',
      );
    }
    const selected = this.candidates[0];
    this.setGrid(selected && this.ready.has(selected) ? selected : null);
  }

  private setGrid(grid: HTMLRevoGridElement | null): void {
    if (this.grid === grid) {
      return;
    }
    this.grid = grid;
    for (const listener of this.listeners) {
      listener();
    }
  }
}

/** Supplies the current projected grid to controls in this scope. */
@Component({
  selector: 'revo-grid-controls-provider',
  standalone: true,
  template: '<ng-content></ng-content>',
  providers: [GridControlsScope],
  host: { style: 'display:contents' },
})
export class GridControlsProvider implements AfterContentInit, OnDestroy {
  @ContentChildren(RevoGrid, { descendants: true, read: ElementRef })
  private grids!: QueryList<ElementRef<HTMLRevoGridElement>>;
  private subscription?: { unsubscribe(): void };
  private candidates = new Set<HTMLRevoGridElement>();
  private destroyed = false;
  constructor(
    @Inject(ElementRef) private readonly host: ElementRef<HTMLElement>,
    @Inject(GridControlsScope) private readonly scope: GridControlsScope,
    @Inject(PLATFORM_ID) private readonly platform: object,
  ) {}
  ngAfterContentInit(): void {
    if (!isPlatformBrowser(this.platform)) {
      return;
    }
    this.updateCandidates();
    this.subscription = this.grids.changes.subscribe(() =>
      this.updateCandidates(),
    );
  }

  @HostListener('aftergridinit', ['$event']) onGridReady(event: Event): void {
    const grid = event.target as HTMLRevoGridElement | null;
    if (grid && this.owns(grid)) {
      this.scope.markReady(grid);
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.subscription?.unsubscribe();
    this.candidates.clear();
  }

  private owns(grid: HTMLRevoGridElement): boolean {
    return (
      grid.closest(
        'revo-grid-controls-provider,[data-rv-grid-controls-scope]',
      ) === this.host.nativeElement
    );
  }

  private updateCandidates(): void {
    const grids = this.grids
      .toArray()
      .map((ref) => ref.nativeElement)
      .filter((grid) => this.owns(grid));
    this.candidates = new Set(grids);
    this.scope.setCandidates(grids);
    for (const grid of grids) {
      // Lazy Stencil grids expose this public lifecycle promise after upgrade.
      // It covers an event that fired before content discovery.
      if (typeof grid.componentOnReady === 'function') {
        void grid.componentOnReady().then(() => {
          if (!this.destroyed && this.candidates.has(grid) && this.owns(grid)) {
            this.scope.markReady(grid);
          }
        });
      }
    }
  }
}

/** Mount a custom control for the current grid. */
@Component({
  selector: 'revo-grid-control',
  standalone: true,
  template: '',
  host: { style: 'display:block' },
})
export class GridControl implements AfterViewInit, OnChanges, OnDestroy {
  @Input() grid: HTMLRevoGridElement | null | undefined;
  @Input() mount?: GridControlMount;
  private dispose?: () => void;
  private unsubscribe?: () => void;
  private ready = false;
  constructor(
    @Inject(ElementRef) private readonly host: ElementRef<HTMLElement>,
    @Inject(PLATFORM_ID) private readonly platform: object,
    @Optional()
    @Inject(GridControlsScope)
    private readonly scope: GridControlsScope | null = null,
  ) {}
  ngAfterViewInit(): void {
    this.ready = isPlatformBrowser(this.platform);
    if (this.ready) {
      this.unsubscribe = this.scope?.subscribe(() => {
        if (this.grid === undefined) {
          this.update();
        }
      });
    }
    this.update();
  }

  ngOnChanges(): void {
    this.update();
  }

  ngOnDestroy(): void {
    this.ready = false;
    this.unsubscribe?.();
    this.dispose?.();
    this.dispose = undefined;
  }

  private update(): void {
    if (!this.ready) {
      return;
    }
    this.dispose?.();
    this.dispose = undefined;
    const grid = this.grid === undefined ? this.scope?.grid : this.grid;
    if (grid && this.mount) {
      this.dispose = mountGridControl(
        this.host.nativeElement,
        grid,
        this.mount,
      );
    }
  }
}
