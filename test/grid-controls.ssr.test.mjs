import assert from 'node:assert/strict';
import { test } from 'node:test';
import '@angular/compiler';
import {
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  inject,
  provideZonelessChangeDetection,
} from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import {
  renderApplication,
  provideServerRendering,
} from '@angular/platform-server';
import {
  GridControl,
  GridControlsProvider,
  GridControlsScope,
} from '../dist/angular-datagrid/fesm2022/revolist-angular-datagrid.mjs';

test('scope and controls render on the server without a DOM', async () => {
  assert.equal(typeof window, 'undefined');
  assert.equal(typeof document, 'undefined');
  class Probe {
    constructor() {
      assert.equal(inject(GridControlsScope).grid, null);
    }
  }
  Component({
    selector: 'scope-probe',
    standalone: true,
    template: 'waiting',
  })(Probe);
  class Host {
    mount = () => {
      throw new Error('Mounted during SSR');
    };
  }
  Component({
    selector: 'test-root',
    standalone: true,
    imports: [GridControlsProvider, GridControl, Probe],
    schemas: [CUSTOM_ELEMENTS_SCHEMA],
    template: `<revo-grid-controls-provider><scope-probe />
      <revo-grid-control [mount]="mount" />
      <revo-grid />
    </revo-grid-controls-provider>`,
  })(Host);
  const html = await renderApplication(
    (context) =>
      bootstrapApplication(
        Host,
        {
          providers: [
            provideServerRendering(),
            provideZonelessChangeDetection(),
          ],
        },
        context,
      ),
    { document: '<test-root></test-root>' },
  );
  assert.match(html, /revo-grid-controls-provider/);
  assert.match(html, /waiting/);
});
