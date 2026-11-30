import {
  Component,
  ElementRef,
  Inject,
  Injectable,
  Input,
  Optional,
  PLATFORM_ID,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import type {
  AfterContentInit,
  AfterViewInit,
  OnChanges,
  OnDestroy,
} from '@angular/core';
import { mountGridControl, observeScopedGrid } from '@revolist/revogrid';
import type { GridControlMount } from '@revolist/revogrid';

/** Angular dependency-injection bridge for the framework-neutral Core scope. */
@Injectable()
export class GridControlsScope implements OnDestroy {
  private current: HTMLRevoGridElement | null = null;
  private readonly listeners = new Set<() => void>();
  private destroyed = false;

  get grid(): HTMLRevoGridElement | null {
    return this.current;
  }

  /** @internal Publish the grid selected by the Core observer. */
  setGrid(grid: HTMLRevoGridElement | null): void {
    if (this.destroyed || this.current === grid) {
      return;
    }
    this.current = grid;
    for (const listener of this.listeners) {
      listener();
    }
  }

  subscribe(listener: () => void): () => void {
    if (this.destroyed) {
      return () => {};
    }
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    const hadGrid = this.current !== null;
    this.current = null;
    try {
      if (hadGrid) {
        for (const listener of this.listeners) {
          listener();
        }
      }
    } finally {
      this.listeners.clear();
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
  private dispose?: () => void;

  constructor(
    @Inject(ElementRef) private readonly host: ElementRef<HTMLElement>,
    @Inject(GridControlsScope) private readonly scope: GridControlsScope,
    @Inject(PLATFORM_ID) private readonly platform: object,
  ) {}

  ngAfterContentInit(): void {
    if (isPlatformBrowser(this.platform)) {
      this.dispose = observeScopedGrid(this.host.nativeElement, (grid) =>
        this.scope.setGrid(grid),
      );
    }
  }

  ngOnDestroy(): void {
    const dispose = this.dispose;
    this.dispose = undefined;
    dispose?.();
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
  private currentGrid?: HTMLRevoGridElement;
  private currentMount?: GridControlMount;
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
      this.update();
    }
  }

  ngOnChanges(): void {
    this.update();
  }

  ngOnDestroy(): void {
    this.ready = false;
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    this.release();
  }

  private release(): void {
    const dispose = this.dispose;
    this.dispose = undefined;
    this.currentGrid = undefined;
    this.currentMount = undefined;
    dispose?.();
  }

  private update(): void {
    if (!this.ready) {
      return;
    }
    const grid =
      (this.grid === undefined ? this.scope?.grid : this.grid) ?? undefined;
    const mount = this.mount;
    if (grid === this.currentGrid && mount === this.currentMount) {
      return;
    }
    this.release();
    if (grid && mount) {
      this.dispose = mountGridControl(this.host.nativeElement, grid, mount);
      this.currentGrid = grid;
      this.currentMount = mount;
    }
  }
}
