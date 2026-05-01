import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render title', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.brand__title')?.textContent).toContain(
      'AI-Enhanced CDMS Mobile',
    );
  });

  it('should expose all primary routes in the bottom navigation', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const links = [...fixture.nativeElement.querySelectorAll('.shell__nav-link')].map(
      (link: Element) => link.textContent?.trim(),
    );

    expect(links).toEqual(['Home', 'Metadata', 'Capture', 'Sync', 'History', 'Login', 'Settings']);
  });
});
