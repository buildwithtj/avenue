import * as React from 'react';
import { createRoot } from 'react-dom/client';
import StaffApp from '../src/webparts/avenueStaff/StaffApp';
import { ensureStaffFont } from '../src/webparts/avenueStaff/font';
import { OWNERS } from '../src/webparts/avenueStaff/context';
import { StaffStore } from '../src/staff/store';
import { SAMPLE_FACILITY, sampleData, sampleSite } from '../src/staff/sample';

ensureStaffFont(document);
const helper: boolean = /[?&]as=helper/.test(window.location.search);
createRoot(document.getElementById('root')!).render(<StaffApp store={new StaffStore(sampleSite(sampleData()), SAMPLE_FACILITY)} me={helper ? { name: 'Sample Helper', email: 'helper@example.com' } : { name: 'Sample Owner', email: OWNERS[0] }} />);
