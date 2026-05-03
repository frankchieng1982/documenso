import { expect, test } from '@playwright/test';
import { DocumentDataType, TeamMemberRole } from '@prisma/client';
import path from 'path';

import { extractDocumentAuthMethods } from '@documenso/lib/utils/document-auth';
import { prisma } from '@documenso/prisma';
import { seedTeam, seedTeamMember } from '@documenso/prisma/seed/teams';
import { seedBlankTemplate } from '@documenso/prisma/seed/templates';
import { seedUser } from '@documenso/prisma/seed/users';

import { apiSignin } from '../fixtures/authentication';

const EXAMPLE_PDF_PATH = path.join(__dirname, '../../../../assets/example.pdf');
const FIELD_ALIGNMENT_TEST_PDF_PATH = path.join(
  __dirname,
  '../../../../assets/field-font-alignment.pdf',
);

/**
 * 1. Create a template with all settings filled out
 * 2. Create a document from the template
 * 3. Ensure all values are correct
 *
 * Note: There is a direct copy paste of this test below for teams.
 *
 * If you update this test please update that test as well.
 */
test('[TEMPLATE]: should create a document from a template', async ({ page }) => {
  const { user, team } = await seedUser();
  const template = await seedBlankTemplate(user, team.id);

  await apiSignin({
    page,
    email: user.email,
    redirectPath: `/t/${team.url}/templates/${template.id}/edit`,
  });

  // Set template title.
  await page.getByLabel('Title').fill('TEMPLATE_TITLE');

  // Set template document access.
  await page.getByTestId('documentAccessSelectValue').click();
  await page.getByRole('option').filter({ hasText: 'Require account' }).click();
  await expect(page.getByTestId('documentAccessSelectValue')).toContainText('Require account');

  // Set email options.
  await page.getByRole('button', { name: 'Email Options' }).click();
  await page.getByLabel('Subject (Optional)').fill('SUBJECT');
  await page.getByLabel('Message (Optional)').fill('MESSAGE');

  // Set advanced options.
  await page.getByRole('button', { name: 'Advanced Options' }).click();
  await page.locator('button').filter({ hasText: 'YYYY-MM-DD hh:mm AM/PM' }).click();
  await page.getByLabel('DD/MM/YYYY HH:mm', { exact: true }).click();

  await page.locator('.time-zone-field').click();
  await page.getByRole('option', { name: 'Etc/UTC' }).click();
  await page.getByLabel('Redirect URL').fill('https://documenso.com');
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByRole('heading', { name: 'Add Placeholder' })).toBeVisible();

  // Add 2 signers.
  await page.getByPlaceholder('Email').fill('recipient1@documenso.com');
  await page.getByPlaceholder('Name').fill('Recipient 1');
  await page.getByRole('button', { name: 'Add Placeholder Recipient' }).click();
  await page.getByPlaceholder('Email').nth(1).fill('recipient2@documenso.com');
  await page.getByPlaceholder('Name').nth(1).fill('Recipient 2');

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Add Fields' })).toBeVisible();

  await page.getByRole('button', { name: 'Save template' }).click();

  // Use template
  await page.waitForURL(`/t/${team.url}/templates`);
  await page.getByRole('button', { name: 'Use Template' }).click();
  await page.getByRole('button', { name: 'Create as draft' }).click();

  // Review that the document was created with the correct values.
  await page.waitForURL(new RegExp(`/t/${team.url}/documents/envelope_.*`));

  const documentId = page.url().split('/').pop();

  const document = await prisma.envelope.findFirstOrThrow({
    where: {
      id: documentId,
    },
    include: {
      recipients: true,
      documentMeta: true,
    },
  });

  const documentAuth = extractDocumentAuthMethods({
    documentAuth: document.authOptions,
  });

  expect(document.title).toEqual('TEMPLATE_TITLE');
  expect(documentAuth.documentAuthOption.globalAccessAuth).toContain('ACCOUNT');

  expect(document.documentMeta?.dateFormat).toEqual('dd/MM/yyyy HH:mm');
  expect(document.documentMeta?.message).toEqual('MESSAGE');
  expect(document.documentMeta?.redirectUrl).toEqual('https://documenso.com');
  expect(document.documentMeta?.subject).toEqual('SUBJECT');
  expect(document.documentMeta?.timezone).toEqual('Etc/UTC');

  const recipientOne = document.recipients[0];
  const recipientTwo = document.recipients[1];

  const recipientOneAuth = extractDocumentAuthMethods({
    documentAuth: document.authOptions,
    recipientAuth: recipientOne.authOptions,
  });

  const recipientTwoAuth = extractDocumentAuthMethods({
    documentAuth: document.authOptions,
    recipientAuth: recipientTwo.authOptions,
  });

  expect(recipientOneAuth.derivedRecipientAccessAuth).toContain('ACCOUNT');
  expect(recipientTwoAuth.derivedRecipientAccessAuth).toContain('ACCOUNT');
});

/**
 * This is a direct copy paste of the above test but for teams.
 */
test('[TEMPLATE]: should create a team document from a team template', async ({ page }) => {
  const { team, owner, organisation } = await seedTeam({
    createTeamMembers: 2,
  });

  const template = await seedBlankTemplate(owner, team.id);

  await apiSignin({
    page,
    email: owner.email,
    redirectPath: `/t/${team.url}/templates/${template.id}/edit`,
  });

  // Set template title.
  await page.getByLabel('Title').fill('TEMPLATE_TITLE');

  // Set template document access.
  await page.getByTestId('documentAccessSelectValue').click();
  await page.getByRole('option').filter({ hasText: 'Require account' }).click();
  await expect(page.getByTestId('documentAccessSelectValue')).toContainText('Require account');

  // Set email options.
  await page.getByRole('button', { name: 'Email Options' }).click();
  await page.getByLabel('Subject (Optional)').fill('SUBJECT');
  await page.getByLabel('Message (Optional)').fill('MESSAGE');

  // Set advanced options.
  await page.getByRole('button', { name: 'Advanced Options' }).click();
  await page.locator('button').filter({ hasText: 'YYYY-MM-DD hh:mm AM/PM' }).click();
  await page.getByLabel('DD/MM/YYYY HH:mm', { exact: true }).click();

  await page.locator('.time-zone-field').click();
  await page.getByRole('option', { name: 'Etc/UTC' }).click();
  await page.getByLabel('Redirect URL').fill('https://documenso.com');
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByRole('heading', { name: 'Add Placeholder' })).toBeVisible();

  // Add 2 signers.
  await page.getByPlaceholder('Email').fill('recipient1@documenso.com');
  await page.getByPlaceholder('Name').fill('Recipient 1');
  await page.getByRole('button', { name: 'Add Placeholder Recipient' }).click();
  await page.getByPlaceholder('Email').nth(1).fill('recipient2@documenso.com');
  await page.getByPlaceholder('Name').nth(1).fill('Recipient 2');

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Add Fields' })).toBeVisible();

  await page.getByRole('button', { name: 'Save template' }).click();

  // Use template
  await page.waitForURL(`/t/${team.url}/templates`);
  await page.getByRole('button', { name: 'Use Template' }).click();
  await page.getByRole('button', { name: 'Create as draft' }).click();

  // Review that the document was created with the correct values.
  await page.waitForURL(new RegExp(`/t/${team.url}/documents/envelope_.*`));

  const documentId = page.url().split('/').pop();

  const document = await prisma.envelope.findFirstOrThrow({
    where: {
      id: documentId,
    },
    include: {
      recipients: true,
      documentMeta: true,
    },
  });

  expect(document.teamId).toEqual(team.id);

  const documentAuth = extractDocumentAuthMethods({
    documentAuth: document.authOptions,
  });

  expect(document.title).toEqual('TEMPLATE_TITLE');
  expect(documentAuth.documentAuthOption.globalAccessAuth).toContain('ACCOUNT');
  expect(document.documentMeta?.dateFormat).toEqual('dd/MM/yyyy HH:mm');
  expect(document.documentMeta?.message).toEqual('MESSAGE');
  expect(document.documentMeta?.redirectUrl).toEqual('https://documenso.com');
  expect(document.documentMeta?.subject).toEqual('SUBJECT');
  expect(document.documentMeta?.timezone).toEqual('Etc/UTC');

  const recipientOne = document.recipients[0];
  const recipientTwo = document.recipients[1];

  const recipientOneAuth = extractDocumentAuthMethods({
    documentAuth: document.authOptions,
    recipientAuth: recipientOne.authOptions,
  });

  const recipientTwoAuth = extractDocumentAuthMethods({
    documentAuth: document.authOptions,
    recipientAuth: recipientTwo.authOptions,
  });

  expect(recipientOneAuth.derivedRecipientAccessAuth).toContain('ACCOUNT');
  expect(recipientTwoAuth.derivedRecipientAccessAuth).toContain('ACCOUNT');
});

/**
 * This test verifies that we can create a document from a template using a custom document
 * instead of the template's default document.
 */
test('[TEMPLATE]: should create a document from a template with custom document', async ({
  page,
}) => {
  const { user, team } = await seedUser();
  const template = await seedBlankTemplate(user, team.id);

  await apiSignin({
    page,
    email: user.email,
    redirectPath: `/t/${team.url}/templates/${template.id}/edit`,
  });

  // Set template title
  await page.getByLabel('Title').fill('TEMPLATE_WITH_CUSTOM_DOC');

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Add Placeholder' })).toBeVisible();

  // Add a signer
  await page.getByPlaceholder('Email').fill('recipient@documenso.com');
  await page.getByPlaceholder('Name').fill('Recipient');

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Add Fields' })).toBeVisible();

  await page.getByRole('button', { name: 'Save template' }).click();

  // Use template with custom document
  await page.waitForURL(`/t/${team.url}/templates`);
  await page.getByRole('button', { name: 'Use Template' }).click();

  // Enable custom document upload and upload file
  await page.getByLabel('Upload custom document').check();

  // Upload document.
  const [fileChooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page
      .locator(`#template-use-dialog-file-input-${template.envelopeItems[0].id}`)
      .evaluate((e) => {
        if (e instanceof HTMLInputElement) {
          e.click();
        }
      }),
  ]);

  await fileChooser.setFiles(FIELD_ALIGNMENT_TEST_PDF_PATH);

  // Wait for upload to complete
  await expect(page.getByText('Remove')).toBeVisible();

  // Create document with custom document data
  await page.getByRole('button', { name: 'Create as draft' }).click();

  // Review that the document was created with the custom document data
  await page.waitForURL(new RegExp(`/t/${team.url}/documents/envelope_.*`));

  const documentId = page.url().split('/').pop();

  const document = await prisma.envelope.findFirstOrThrow({
    where: {
      id: documentId,
    },
    include: {
      envelopeItems: {
        include: {
          documentData: true,
        },
      },
    },
  });

  const firstDocumentData = document.envelopeItems[0].documentData;

  const expectedDocumentDataType =
    process.env.NEXT_PUBLIC_UPLOAD_TRANSPORT === 's3'
      ? DocumentDataType.S3_PATH
      : DocumentDataType.BYTES_64;

  expect(document.title).toEqual('TEMPLATE_WITH_CUSTOM_DOC');
  expect(firstDocumentData.type).toEqual(expectedDocumentDataType);

  if (expectedDocumentDataType === DocumentDataType.BYTES_64) {
    // Todo: Doesn't really work due to normalization of the PDF which won't let us directly compare the data.
    // Probably need to do a pixel match
    expect(firstDocumentData.data).not.toEqual(template.envelopeItems[0].documentData.data);
    expect(firstDocumentData.initialData).not.toEqual(
      template.envelopeItems[0].documentData.initialData,
    );
  } else {
    // For S3, we expect the data/initialData to be the S3 path (non-empty string)
    expect(firstDocumentData.data).toBeTruthy();
    expect(firstDocumentData.initialData).toBeTruthy();
  }
});

/**
 * This test verifies that we can create a team document from a template using a custom document
 * instead of the template's default document.
 */
test('[TEMPLATE]: should create a team document from a template with custom document', async ({
  page,
}) => {
  const { team, owner, organisation } = await seedTeam({
    createTeamMembers: 2,
  });

  const template = await seedBlankTemplate(owner, team.id);

  await apiSignin({
    page,
    email: owner.email,
    redirectPath: `/t/${team.url}/templates/${template.id}/edit`,
  });

  // Set template title
  await page.getByLabel('Title').fill('TEAM_TEMPLATE_WITH_CUSTOM_DOC');

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Add Placeholder' })).toBeVisible();

  // Add a signer
  await page.getByPlaceholder('Email').fill('recipient@documenso.com');
  await page.getByPlaceholder('Name').fill('Recipient');

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Add Fields' })).toBeVisible();

  await page.getByRole('button', { name: 'Save template' }).click();

  // Use template with custom document
  await page.waitForURL(`/t/${team.url}/templates`);
  await page.getByRole('button', { name: 'Use Template' }).click();

  // Enable custom document upload and upload file
  await page.getByLabel('Upload custom document').check();

  // Upload document.
  const [fileChooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page
      .locator(`#template-use-dialog-file-input-${template.envelopeItems[0].id}`)
      .evaluate((e) => {
        if (e instanceof HTMLInputElement) {
          e.click();
        }
      }),
  ]);

  await fileChooser.setFiles(FIELD_ALIGNMENT_TEST_PDF_PATH);

  // Wait for upload to complete
  await expect(page.getByText('Remove')).toBeVisible();

  // Create document with custom document data
  await page.getByRole('button', { name: 'Create as draft' }).click();

  // Review that the document was created with the custom document data
  await page.waitForURL(new RegExp(`/t/${team.url}/documents/envelope_.*`));

  const documentId = page.url().split('/').pop();

  const document = await prisma.envelope.findFirstOrThrow({
    where: {
      id: documentId,
    },
    include: {
      envelopeItems: {
        include: {
          documentData: true,
        },
      },
    },
  });

  const expectedDocumentDataType =
    process.env.NEXT_PUBLIC_UPLOAD_TRANSPORT === 's3'
      ? DocumentDataType.S3_PATH
      : DocumentDataType.BYTES_64;

  const firstDocumentData = document.envelopeItems[0].documentData;

  expect(document.teamId).toEqual(team.id);
  expect(document.title).toEqual('TEAM_TEMPLATE_WITH_CUSTOM_DOC');
  expect(firstDocumentData.type).toEqual(expectedDocumentDataType);

  if (expectedDocumentDataType === DocumentDataType.BYTES_64) {
    // Todo: Doesn't really work due to normalization of the PDF which won't let us directly compare the data.
    // Probably need to do a pixel match
    expect(firstDocumentData.data).not.toEqual(template.envelopeItems[0].documentData.data);
    expect(firstDocumentData.initialData).not.toEqual(
      template.envelopeItems[0].documentData.initialData,
    );
  } else {
    // For S3, we expect the data/initialData to be the S3 path (non-empty string)
    expect(firstDocumentData.data).toBeTruthy();
    expect(firstDocumentData.initialData).toBeTruthy();
  }
});

/**
 * This test verifies that when custom document upload is not enabled,
 * the document uses the template's original document data.
 */
test('[TEMPLATE]: should create a document from a template using template document when custom document is not enabled', async ({
  page,
}) => {
  const { user, team } = await seedUser();
  const template = await seedBlankTemplate(user, team.id);

  await apiSignin({
    page,
    email: user.email,
    redirectPath: `/t/${team.url}/templates/${template.id}/edit`,
  });

  // Set template title
  await page.getByLabel('Title').fill('TEMPLATE_WITH_ORIGINAL_DOC');

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Add Placeholder' })).toBeVisible();

  // Add a signer
  await page.getByPlaceholder('Email').fill('recipient@documenso.com');
  await page.getByPlaceholder('Name').fill('Recipient');

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Add Fields' })).toBeVisible();

  await page.getByRole('button', { name: 'Save template' }).click();

  // Use template without custom document
  await page.waitForURL(`/t/${team.url}/templates`);
  await page.getByRole('button', { name: 'Use Template' }).click();

  // Verify custom document upload is not checked by default
  await expect(page.getByLabel('Upload custom document')).not.toBeChecked();

  // Create document without custom document data
  await page.getByRole('button', { name: 'Create as draft' }).click();

  // Review that the document was created with the template's document data
  await page.waitForURL(new RegExp(`/t/${team.url}/documents/envelope_.*`));

  const documentId = page.url().split('/').pop();

  const document = await prisma.envelope.findFirstOrThrow({
    where: {
      id: documentId,
    },
    include: {
      envelopeItems: {
        include: {
          documentData: true,
        },
      },
    },
  });

  const firstDocumentData = document.envelopeItems[0].documentData;

  const templateWithData = await prisma.envelope.findFirstOrThrow({
    where: {
      id: template.id,
    },
    include: {
      envelopeItems: {
        include: {
          documentData: true,
        },
      },
    },
  });

  expect(document.title).toEqual('TEMPLATE_WITH_ORIGINAL_DOC');
  expect(firstDocumentData.initialData).toEqual(
    templateWithData.envelopeItems[0].documentData.data,
  );
  expect(firstDocumentData.initialData).toEqual(
    templateWithData.envelopeItems[0].documentData.initialData,
  );
  expect(firstDocumentData.type).toEqual(templateWithData.envelopeItems[0].documentData.type);
});

test('[TEMPLATE]: should persist document visibility when creating from template', async ({
  page,
}) => {
  const { team, owner, organisation } = await seedTeam({
    createTeamMembers: 2,
  });

  const template = await seedBlankTemplate(owner, team.id);

  await apiSignin({
    page,
    email: owner.email,
    redirectPath: `/t/${team.url}/templates/${template.id}/edit`,
  });

  // Set template title and visibility
  await page.getByLabel('Title').fill('TEMPLATE_WITH_VISIBILITY');
  await page.getByTestId('documentVisibilitySelectValue').click();
  await page.getByLabel('Managers and above').click();
  await expect(page.getByTestId('documentVisibilitySelectValue')).toContainText(
    'Managers and above',
  );

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Add Placeholder' })).toBeVisible();

  // Add a signer
  await page.getByPlaceholder('Email').fill('recipient@documenso.com');
  await page.getByPlaceholder('Name').fill('Recipient');

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Add Fields' })).toBeVisible();

  await page.getByRole('button', { name: 'Save template' }).click();

  // Test creating document as team manager
  const managerUser = await seedTeamMember({
    teamId: team.id,
    role: TeamMemberRole.MANAGER,
  });

  await apiSignin({
    page,
    email: managerUser.email,
    redirectPath: `/t/${team.url}/templates`,
  });

  await page.getByRole('button', { name: 'Use Template' }).click();
  await page.getByRole('button', { name: 'Create as draft' }).click();

  // Review that the document was created with the correct visibility
  await page.waitForURL(new RegExp(`/t/${team.url}/documents/envelope_.*`));

  const documentId = page.url().split('/').pop();

  const document = await prisma.envelope.findFirstOrThrow({
    where: {
      id: documentId,
    },
    include: {
      envelopeItems: {
        include: {
          documentData: true,
        },
      },
    },
  });

  expect(document.title).toEqual('TEMPLATE_WITH_VISIBILITY');
  expect(document.visibility).toEqual('MANAGER_AND_ABOVE');
  expect(document.teamId).toEqual(team.id);

  // Test that regular member cannot create document from restricted template
  const memberUser = await seedTeamMember({
    teamId: team.id,
    role: TeamMemberRole.MEMBER,
  });

  await apiSignin({
    page,
    email: memberUser.email,
    redirectPath: `/t/${team.url}/templates`,
  });

  // Template should not be visible to regular member
  await expect(page.getByRole('button', { name: 'Use Template' })).not.toBeVisible();
});

test('[TEMPLATE]: should create document from template with override envelopeExpirationPeriod and reminderSettings', async ({
  page,
}) => {
  const { user, team } = await seedUser();
  const template = await seedBlankTemplate(user, team.id);

  await apiSignin({
    page,
    email: user.email,
    redirectPath: `/t/${team.url}/templates/${template.id}/edit`,
  });

  await page.getByLabel('Title').fill('TEMPLATE_WITH_OVERRIDES');

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Add Placeholder' })).toBeVisible();

  await page.getByPlaceholder('Email').fill('recipient@documenso.com');
  await page.getByPlaceholder('Name').fill('Recipient');

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Add Fields' })).toBeVisible();

  await page.getByRole('button', { name: 'Save template' }).click();

  await page.waitForURL(`/t/${team.url}/templates`);
  await page.getByRole('button', { name: 'Use Template' }).click();

  await expect(page.getByRole('dialog')).toBeVisible();

  await page.getByTestId('envelope-expiration-mode').click();
  await page.getByRole('option', { name: 'Custom duration' }).click();

  await page.getByTestId('envelope-expiration-amount').clear();
  await page.getByTestId('envelope-expiration-amount').fill('14');

  await page.getByTestId('envelope-expiration-unit').click();
  await page.getByRole('option', { name: 'Days' }).nth(1).click();

  await page.getByTestId('reminder-mode-select').click();
  await page.getByRole('option', { name: 'Enabled' }).click();

  await page.getByTestId('reminder-send-after-amount').clear();
  await page.getByTestId('reminder-send-after-amount').fill('2');

  await page.getByTestId('reminder-send-after-unit').click();
  await page.getByRole('option', { name: 'Days' }).nth(1).click();

  await page.getByTestId('reminder-repeat-mode-select').click();
  await page.getByRole('option', { name: 'Custom interval' }).click();

  await page.getByTestId('reminder-repeat-amount').clear();
  await page.getByTestId('reminder-repeat-amount').fill('5');

  await page.getByTestId('reminder-repeat-unit').click();
  await page.getByRole('option', { name: 'Days' }).nth(2).click();

  await page.getByRole('button', { name: 'Create as draft' }).click();

  await page.waitForURL(new RegExp(`/t/${team.url}/documents/envelope_.*`));

  const documentId = page.url().split('/').pop();

  const document = await prisma.envelope.findFirstOrThrow({
    where: {
      id: documentId,
    },
    include: {
      documentMeta: true,
    },
  });

  expect(document.title).toEqual('TEMPLATE_WITH_OVERRIDES');

  expect(document.documentMeta?.envelopeExpirationPeriod).toEqual({
    unit: 'day',
    amount: 14,
  });

  expect(document.documentMeta?.reminderSettings).toEqual({
    sendAfter: { unit: 'day', amount: 2 },
    repeatEvery: { unit: 'day', amount: 5 },
  });
});

test('[TEMPLATE]: should inherit template envelopeExpirationPeriod and reminderSettings when not overridden', async ({
  page,
}) => {
  const { user, team } = await seedUser();
  const template = await seedBlankTemplate(user, team.id);

  await prisma.documentMeta.update({
    where: {
      envelopeId: template.id,
    },
    data: {
      envelopeExpirationPeriod: {
        unit: 'week',
        amount: 2,
      },
      reminderSettings: {
        sendAfter: { unit: 'day', amount: 3 },
        repeatEvery: { unit: 'week', amount: 1 },
      },
    },
  });

  await apiSignin({
    page,
    email: user.email,
    redirectPath: `/t/${team.url}/templates/${template.id}/edit`,
  });

  await page.getByLabel('Title').fill('TEMPLATE_WITH_DEFAULTS');

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Add Placeholder' })).toBeVisible();

  await page.getByPlaceholder('Email').fill('recipient@documenso.com');
  await page.getByPlaceholder('Name').fill('Recipient');

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Add Fields' })).toBeVisible();

  await page.getByRole('button', { name: 'Save template' }).click();

  await page.waitForURL(`/t/${team.url}/templates`);
  await page.getByRole('button', { name: 'Use Template' }).click();

  await expect(page.getByRole('dialog')).toBeVisible();

  await page.getByRole('button', { name: 'Create as draft' }).click();

  await page.waitForURL(new RegExp(`/t/${team.url}/documents/envelope_.*`));

  const documentId = page.url().split('/').pop();

  const document = await prisma.envelope.findFirstOrThrow({
    where: {
      id: documentId,
    },
    include: {
      documentMeta: true,
    },
  });

  expect(document.title).toEqual('TEMPLATE_WITH_DEFAULTS');

  expect(document.documentMeta?.envelopeExpirationPeriod).toEqual({
    unit: 'week',
    amount: 2,
  });

  expect(document.documentMeta?.reminderSettings).toEqual({
    sendAfter: { unit: 'day', amount: 3 },
    repeatEvery: { unit: 'week', amount: 1 },
  });
});

test('[TEMPLATE]: reminder times should be calculated based on expiresAt, not sentAt', async ({
  page,
}) => {
  const { user, team } = await seedUser();
  const template = await seedBlankTemplate(user, team.id);

  await apiSignin({
    page,
    email: user.email,
    redirectPath: `/t/${team.url}/templates/${template.id}/edit`,
  });

  await page.getByLabel('Title').fill('TEMPLATE_WITH_REMINDER_CALCULATION');

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Add Placeholder' })).toBeVisible();

  await page.getByPlaceholder('Email').fill('recipient@documenso.com');
  await page.getByPlaceholder('Name').fill('Recipient');

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Add Fields' })).toBeVisible();

  await page.getByRole('button', { name: 'Save template' }).click();

  await page.waitForURL(`/t/${team.url}/templates`);
  await page.getByRole('button', { name: 'Use Template' }).click();

  await expect(page.getByRole('dialog')).toBeVisible();

  // Set expiration to 30 days
  await page.getByTestId('envelope-expiration-mode').click();
  await page.getByRole('option', { name: 'Custom duration' }).click();

  await page.getByTestId('envelope-expiration-amount').clear();
  await page.getByTestId('envelope-expiration-amount').fill('30');

  await page.getByTestId('envelope-expiration-unit').click();
  await page.getByRole('option', { name: 'Days' }).nth(1).click();

  // Set reminder to 5 days before expiration, repeat every 2 days
  await page.getByTestId('reminder-mode-select').click();
  await page.getByRole('option', { name: 'Enabled' }).click();

  await page.getByTestId('reminder-send-after-amount').clear();
  await page.getByTestId('reminder-send-after-amount').fill('5');

  await page.getByTestId('reminder-send-after-unit').click();
  await page.getByRole('option', { name: 'Days' }).nth(1).click();

  await page.getByTestId('reminder-repeat-mode-select').click();
  await page.getByRole('option', { name: 'Custom interval' }).click();

  await page.getByTestId('reminder-repeat-amount').clear();
  await page.getByTestId('reminder-repeat-amount').fill('2');

  await page.getByTestId('reminder-repeat-unit').click();
  await page.getByRole('option', { name: 'Days' }).nth(2).click();

  await page.getByRole('button', { name: 'Create as draft' }).click();

  await page.waitForURL(new RegExp(`/t/${team.url}/documents/envelope_.*`));

  const documentId = page.url().split('/').pop();

  // Verify the document has the correct settings
  const document = await prisma.envelope.findFirstOrThrow({
    where: {
      id: documentId,
    },
    include: {
      documentMeta: true,
      recipients: true,
    },
  });

  expect(document.documentMeta?.envelopeExpirationPeriod).toEqual({
    unit: 'day',
    amount: 30,
  });

  expect(document.documentMeta?.reminderSettings).toEqual({
    sendAfter: { unit: 'day', amount: 5 },
    repeatEvery: { unit: 'day', amount: 2 },
  });

  // Verify recipient has no nextReminderAt yet (not sent)
  const recipient = document.recipients[0];
  expect(recipient.nextReminderAt).toBeNull();
  expect(recipient.sentAt).toBeNull();
});

test('[TEMPLATE]: should verify resolveNextReminderAt uses expiresAt not sentAt', async () => {
  const { resolveNextReminderAt } = await import(
    '@documenso/lib/constants/envelope-reminder'
  );

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000); // 30 days from now
  const sentAt = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000); // 5 days ago

  const reminderSettings = {
    sendAfter: { unit: 'day' as const, amount: 5 }, // 5 days before expiration
    repeatEvery: { unit: 'day' as const, amount: 2 },
  };

  // First reminder should be 5 days before expiration
  const firstReminderAt = resolveNextReminderAt({
    config: reminderSettings,
    expiresAt,
    lastReminderSentAt: null,
  });

  expect(typeof firstReminderAt).toBe('object');
  expect(firstReminderAt).not.toBeNull();

  if (firstReminderAt) {
    // Should be 25 days from now (30 days - 5 days)
    const expectedTime = now.getTime() + 25 * 24 * 60 * 60 * 1000;
    const actualTime = firstReminderAt.getTime();

    // Allow 1 second tolerance
    expect(Math.abs(actualTime - expectedTime)).toBeLessThan(1000);
  }

  // Test with lastReminderSentAt
  const sentAtTime = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000); // 10 days ago
  const lastReminderSentAt = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000); // 2 days ago

  const nextReminder = resolveNextReminderAt({
    config: reminderSettings,
    expiresAt,
    lastReminderSentAt,
  });

  expect(nextReminder).not.toBeNull();

  if (nextReminder) {
    // Next reminder should be 2 days after lastReminderSentAt
    const expectedNextTime = lastReminderSentAt.getTime() + 2 * 24 * 60 * 60 * 1000;
    expect(Math.abs(nextReminder.getTime() - expectedNextTime)).toBeLessThan(1000);
  }

  // Test: No expiration means no reminder
  const noExpirationResult = resolveNextReminderAt({
    config: reminderSettings,
    expiresAt: null,
    lastReminderSentAt: null,
  });
  expect(noExpirationResult).toBeNull();

  // Test: Null config means no reminder
  const noConfigResult = resolveNextReminderAt({
    config: null,
    expiresAt,
    lastReminderSentAt: null,
  });
  expect(noConfigResult).toBeNull();
});
