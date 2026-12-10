import React from 'react';
import { getIntlExamsWorkspaceData } from './actions';
import IntlExamsWorkspaceClient from './IntlExamsWorkspaceClient';

export const dynamic = 'force-dynamic';

export default async function InternationalExamsPage() {
  const initialData = await getIntlExamsWorkspaceData();
  return <IntlExamsWorkspaceClient initialData={initialData} />;
}
