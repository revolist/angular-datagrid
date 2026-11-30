import assert from "node:assert/strict";
import { test } from "node:test";
import { installDom, until } from "./scope-dom.mjs";

const window = installDom();
await import("@angular/compiler");
const {
  Component,
  ElementRef,
  inject,
  provideZonelessChangeDetection,
  signal,
} = await import("@angular/core");
const { TestBed } = await import("@angular/core/testing");
const { BrowserTestingModule, platformBrowserTesting } = await import(
  "@angular/platform-browser/testing"
);
const { GridControlsProvider, GridControl, GridControlsScope } = await import(
  "../dist/angular-datagrid/fesm2022/revolist-angular-datagrid.mjs"
);
const { CUSTOM_ELEMENTS_SCHEMA } = await import("@angular/core");

test("projected scopes isolate nested grids and survive replacement", async () => {
  const mounts = [];
  const releases = [];
  const observed = new Map();
  class Probe {
    constructor() {
      const scope = inject(GridControlsScope);
      const id = inject(ElementRef).nativeElement.getAttribute("id");
      observed.set(id, scope.grid);
      this.unsubscribe = scope.subscribe(() => observed.set(id, scope.grid));
    }
    ngOnDestroy() {
      this.unsubscribe();
    }
  }
  Component({ selector: "scope-probe", standalone: true, template: "" })(Probe);

  class Host {
    key = signal(1);
    override = signal(undefined);
    mount = (target, grid, signal) => {
      mounts.push(grid);
      target.append(document.createElement("revo-grid"));
      return () => {
        assert.equal(signal.aborted, true);
        releases.push(grid);
      };
    };
  }
  Component({
    standalone: true,
    imports: [GridControlsProvider, GridControl, Probe],
    schemas: [CUSTOM_ELEMENTS_SCHEMA],
    template: `<revo-grid-controls-provider>
      <scope-probe id="outer-probe" />
      <revo-grid-control [mount]="mount" [grid]="override()" />
      @if (key() === 1) { <revo-grid id="outer" /> }
      @if (key() === 2) { <revo-grid id="outer" /> }
      <revo-grid-controls-provider>
        <scope-probe id="inner-probe" />
        <revo-grid id="inner" />
      </revo-grid-controls-provider>
    </revo-grid-controls-provider>`,
  })(Host);
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
  let fixture;
  try {
    await TestBed.configureTestingModule({
      imports: [Host],
      providers: [provideZonelessChangeDetection()],
    }).compileComponents();
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const host = fixture.nativeElement;
    const first = host.querySelector("#outer");
    const inner = host.querySelector("#inner");
    assert.equal(observed.get("outer-probe"), null);
    assert.equal(mounts.length, 0);
    inner.initialize();
    await until(() => assert.equal(observed.get("inner-probe"), inner));
    assert.equal(observed.get("outer-probe"), null);
    first.initialize();
    await until(() => assert.deepEqual(mounts, [first]));
    assert.equal(observed.get("outer-probe"), first);
    fixture.componentInstance.override.set(first);
    fixture.detectChanges();
    assert.deepEqual(mounts, [first]);
    fixture.componentInstance.override.set(null);
    fixture.detectChanges();
    await until(() => assert.deepEqual(releases, [first]));
    fixture.componentInstance.override.set(undefined);
    fixture.detectChanges();
    await until(() => assert.deepEqual(mounts, [first, first]));
    fixture.componentInstance.key.set(2);
    fixture.detectChanges();
    const second = host.querySelector("#outer");
    assert.notEqual(second, first);
    await until(() => assert.equal(observed.get("outer-probe"), null));
    second.initialize();
    await until(() => assert.equal(mounts.at(-1), second));
    fixture.componentInstance.key.set(0);
    fixture.detectChanges();
    await until(() => assert.equal(observed.get("outer-probe"), null));
    assert.deepEqual(releases, [first, first, second]);
    assert.equal(observed.get("inner-probe"), inner);
  } finally {
    fixture?.destroy();
    TestBed.resetTestingModule();
    TestBed.resetTestEnvironment();
    await window.happyDOM.close();
  }
});
