import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { DisplayMode, Version } from '@microsoft/sp-core-library';
import { SPHttpClient, type SPHttpClientResponse } from '@microsoft/sp-http';
import { type IPropertyPaneConfiguration, PropertyPaneTextField } from '@microsoft/sp-property-pane';
import { BaseClientSideWebPart } from '@microsoft/sp-webpart-base';

import * as strings from 'AvenueStaffWebPartStrings';
import StaffApp from './StaffApp';
import { ensureStaffFont } from './font';
import { type ITransport, StaffStore } from '../../staff/store';
import { userEmailOf } from '../../avenue/user';
import { acquireImmersive, forceReleaseImmersive } from '../avenuePortal/immersive';

export interface IAvenueStaffWebPartProps { facilityId: string }

export default class AvenueStaffWebPart extends BaseClientSideWebPart<IAvenueStaffWebPartProps> {
  private _root: Root | undefined;
  private _store: StaffStore | undefined;

  protected onInit(): Promise<void> {
    ensureStaffFont(document);
    // Never hide the page chrome while someone edits the page.
    if (this.displayMode === DisplayMode.Read) { acquireImmersive(); }
    return super.onInit();
  }

  public render(): void {
    const id: string = (this.properties.facilityId || '').trim();
    if (id && (!this._store || this._store.facilityId !== id)) { this._store = new StaffStore(this._transport, id); }
    if (!this._root) { this._root = createRoot(this.domElement); }
    const u: { displayName: string; email: string; loginName: string } = this.context.pageContext.user;
    this._root.render(React.createElement(StaffApp, { store: id ? this._store : undefined, me: { name: u.displayName, email: userEmailOf(u.email, u.loginName) }, inPage: this.displayMode === DisplayMode.Edit }));
  }

  // Runs as the signed-in staff account; SharePoint permissions decide. Reads retry twice when SharePoint is busy (429, 503).
  private _transport: ITransport = {
    get: (path) => {
      const url: string = /^https:/.test(path) ? path : `${this.context.pageContext.web.absoluteUrl}/_api/web/${path}`;
      const go = (n: number): Promise<Record<string, unknown>> => this.context.spHttpClient.get(url, SPHttpClient.configurations.v1).then((r: SPHttpClientResponse) => {
        if ((r.status === 429 || r.status === 503) && n < 2) {
          return new Promise<void>(resolve => window.setTimeout(resolve, 1000 * Math.min(10, Number(r.headers.get('Retry-After')) || 2 * (n + 1)))).then(() => go(n + 1));
        }
        if (!r.ok) { throw new Error(why(r.status)); }
        return r.json();
      });
      return go(0);
    },
    post: (path, body, headers) => {
      const file: boolean = body instanceof Blob;
      return this.context.spHttpClient.post(`${this.context.pageContext.web.absoluteUrl}/_api/web/${path}`, SPHttpClient.configurations.v1, {
        headers: { Accept: 'application/json;odata=nometadata', ...(file ? {} : { 'Content-Type': 'application/json;odata=nometadata' }), ...headers },
        body: body === undefined ? undefined : file ? body as Blob : JSON.stringify(body)
      }).then((r: SPHttpClientResponse) => {
        if (!r.ok) { throw new Error(why(r.status)); }
        return r.text().then(t => (t ? JSON.parse(t) : {}));
      });
    }
  };

  protected onDispose(): void {
    this._root?.unmount();
    this._root = undefined;
    forceReleaseImmersive();
  }
  protected get dataVersion(): Version { return Version.parse('1.0'); }
  protected getPropertyPaneConfiguration(): IPropertyPaneConfiguration {
    return { pages: [{ header: { description: strings.PropertyPaneDescription }, groups: [{ groupName: strings.BasicGroupName, groupFields: [PropertyPaneTextField('facilityId', { label: strings.FacilityIdFieldLabel })] }] }] };
  }
}

function why(status: number): string {
  return status === 403 || status === 401 ? 'This account does not have access to this.' : status === 429 || status === 503 ? 'SharePoint is busy. Try again in a minute.' : `SharePoint returned ${status}.`;
}
