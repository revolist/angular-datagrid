import { Component, signal } from '@angular/core';
import {
  Template,
  Editor,
  ColumnRegular,
  Editors,
  RevoGrid,
} from 'angular-datagrid';
import { CellComponent } from './cell/cell.component';
import { EditorComponent } from './editor/editor.component';
import { AppPlugin } from './app.plugin';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RevoGrid],
  template: `<revo-grid
    [source]="source()"
    [columns]="columns"
    [editors]="editors"
    [plugins]="plugins"
  ></revo-grid>`,
})
export class AppComponent {
  source = signal([
    {
      name: 'Initial',
      details: 'Initial Details',
    },
  ]);
  columns: ColumnRegular[] = [];
  editors: Editors = {};
  plugins = [AppPlugin];

  constructor() {
    this.source.set(
      Array.from({ length: 100 }, (_, i) => ({
        name: (i + 1).toString(),
        details: `Item ${i + 1}`,
      })),
    );
    const MY_EDITOR = 'custom-editor';
    this.columns = [
      {
        prop: 'name',
        name: 'First',
        sortable: true,
        editor: MY_EDITOR,
        cellTemplate: Template(CellComponent),
      },
      {
        prop: 'details',
        name: 'Second',
      },
    ];
    this.editors = { [MY_EDITOR]: Editor(EditorComponent) };
  }
}
