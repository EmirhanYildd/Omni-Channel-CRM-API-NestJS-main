import { useEffect, useMemo, useState } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { ActionStatus } from '@/components/app/action-status';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/app/page-header';
import { PaginationControls } from '@/components/app/pagination-controls';
import {
  createCustomer,
  deleteCustomer,
  getCustomer,
  listCustomers,
  updateCustomer,
} from '@/features/customers/api/customers-api';
import {
  CUSTOMER_SOURCE_OPTIONS,
  DEFAULT_CUSTOMER_SOURCE,
  formatCustomerSourceLabel,
  type CustomerSource,
} from '@/features/customers/customer-source-options';
import {
  createContact,
  deleteContact,
  listContacts,
  updateContact,
} from '@/features/contacts/api/contacts-api';
import { createNote, listNotes } from '@/features/notes/api/notes-api';
import {
  DEFAULT_PAGE_SIZE,
} from '@/lib/api/pagination';
import { useWorkspaceQueryScope } from '@/lib/auth/use-workspace-query-scope';
import { formatDate } from '@/lib/format/formatters';
import { useActionFeedback } from '@/lib/ui/use-action-feedback';
import { useUndoableDelete } from '@/lib/ui/use-undoable-delete';

type CustomerForm = {
  name: string;
  email: string;
  phone: string;
  source: CustomerSource;
};

const emptyCustomerForm: CustomerForm = {
  name: '',
  email: '',
  phone: '',
  source: DEFAULT_CUSTOMER_SOURCE,
};

export function CustomersPage() {
  const { queryScope, enabled } = useWorkspaceQueryScope();
  const queryClient = useQueryClient();
  const {
    highlightedId,
    reportError,
    reportInfo,
    reportPending,
    reportSuccess,
    statusMap,
  } = useActionFeedback();
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [contactsPage, setContactsPage] = useState(1);
  const [notesPage, setNotesPage] = useState(1);
  const [createForm, setCreateForm] = useState<CustomerForm>(emptyCustomerForm);
  const [editForm, setEditForm] = useState<CustomerForm>(emptyCustomerForm);
  const [contactForm, setContactForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    title: '',
    isPrimary: false,
  });
  const [noteContent, setNoteContent] = useState('');

  const customersQuery = useQuery({
    queryKey: ['customers', queryScope, search, page],
    queryFn: () =>
      listCustomers({
        q: search || undefined,
        page,
        limit: DEFAULT_PAGE_SIZE,
      }),
    enabled,
  });

  const customerDetailQuery = useQuery({
    queryKey: ['customer-detail', queryScope, selectedCustomerId],
    queryFn: () => getCustomer(selectedCustomerId!),
    enabled: enabled && Boolean(selectedCustomerId),
  });

  const contactsQuery = useQuery({
    queryKey: ['customer-contacts', queryScope, selectedCustomerId, contactsPage],
    queryFn: () =>
      listContacts(selectedCustomerId!, {
        page: contactsPage,
        limit: DEFAULT_PAGE_SIZE,
      }),
    enabled: enabled && Boolean(selectedCustomerId),
  });

  const notesQuery = useQuery({
    queryKey: ['customer-notes', queryScope, selectedCustomerId, notesPage],
    queryFn: () =>
      listNotes({
        entityType: 'customer',
        entityId: selectedCustomerId!,
        page: notesPage,
        limit: DEFAULT_PAGE_SIZE,
      }),
    enabled: enabled && Boolean(selectedCustomerId),
  });

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['customers'] }),
      queryClient.invalidateQueries({ queryKey: ['customer-detail'] }),
      queryClient.invalidateQueries({ queryKey: ['customer-contacts'] }),
      queryClient.invalidateQueries({ queryKey: ['customer-notes'] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: createCustomer,
    onMutate: () => {
      reportPending('account-create', 'Saving account...');
    },
    onSuccess: async (customer) => {
      setCreateForm(emptyCustomerForm);
      setPage(1);
      setSelectedCustomerId(customer.id);
      reportSuccess({
        scope: 'account-create',
        title: 'Account created',
        description: customer.name,
        statusMessage: 'Saved successfully.',
        highlightId: customer.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'account-create',
        title: 'Account creation failed',
        error,
        fallbackMessage: 'Account creation failed.',
      }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: CustomerForm }) =>
      updateCustomer(id, {
        name: input.name,
        email: input.email || undefined,
        phone: input.phone || undefined,
        source: input.source,
      }),
    onMutate: () => {
      reportPending('account-edit', 'Saving account...');
    },
    onSuccess: async () => {
      if (selectedCustomerId) {
        reportSuccess({
          scope: 'account-edit',
          title: 'Account updated',
          description: editForm.name,
          statusMessage: 'Saved successfully.',
          highlightId: selectedCustomerId,
        });
      }
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'account-edit',
        title: 'Account update failed',
        error,
        fallbackMessage: 'Account update failed.',
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteCustomer,
  });

  const createContactMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: typeof contactForm }) =>
      createContact(id, {
        firstName: input.firstName,
        lastName: input.lastName || undefined,
        email: input.email || undefined,
        phone: input.phone || undefined,
        title: input.title || undefined,
        isPrimary: input.isPrimary,
      }),
    onMutate: () => {
      reportPending('contacts', 'Saving contact...');
    },
    onSuccess: async (contact) => {
      setContactForm({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        title: '',
        isPrimary: false,
      });
      setContactsPage(1);
      reportSuccess({
        scope: 'contacts',
        title: 'Contact created',
        description: formatContactName(contact),
        statusMessage: 'Saved successfully.',
        highlightId: contact.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'contacts',
        title: 'Contact creation failed',
        error,
        fallbackMessage: 'Contact creation failed.',
      }),
  });

  const makePrimaryMutation = useMutation({
    mutationFn: ({ customerId, contactId }: { customerId: string; contactId: string }) =>
      updateContact(customerId, contactId, { isPrimary: true }),
    onMutate: () => {
      reportPending('contacts', 'Saving contact...');
    },
    onSuccess: async (contact) => {
      reportSuccess({
        scope: 'contacts',
        title: 'Primary contact updated',
        description: formatContactName(contact),
        statusMessage: 'Saved successfully.',
        highlightId: contact.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'contacts',
        title: 'Contact update failed',
        error,
        fallbackMessage: 'Contact update failed.',
      }),
  });

  const deleteContactMutation = useMutation({
    mutationFn: ({ customerId, contactId }: { customerId: string; contactId: string }) =>
      deleteContact(customerId, contactId),
  });

  const createNoteMutation = useMutation({
    mutationFn: ({ entityId, content }: { entityId: string; content: string }) =>
      createNote({
        entityType: 'customer',
        entityId,
        content,
      }),
    onMutate: () => {
      reportPending('notes', 'Saving note...');
    },
    onSuccess: async (note) => {
      setNoteContent('');
      setNotesPage(1);
      reportSuccess({
        scope: 'notes',
        title: 'Note added',
        description: note.title ?? note.type,
        statusMessage: 'Saved successfully.',
        highlightId: note.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'notes',
        title: 'Note creation failed',
        error,
        fallbackMessage: 'Note creation failed.',
      }),
  });

  const { pendingIds: pendingCustomerDeleteIds, scheduleDelete: scheduleCustomerDelete } =
    useUndoableDelete<{ id: string; name: string }>({
      onCommit: async (customer) => {
        await deleteMutation.mutateAsync(customer.id);
        if (selectedCustomerId === customer.id) {
          setSelectedCustomerId(null);
        }
        reportSuccess({
          scope: 'account-edit',
          title: 'Account archived',
          description: customer.name,
          statusMessage: 'Archive completed successfully.',
        });
        await invalidate();
      },
      onCommitError: (error) =>
        reportError({
          scope: 'account-edit',
          title: 'Account archive failed',
          error,
          fallbackMessage: 'Account delete failed.',
        }),
      onUndo: (customer) => {
        setSelectedCustomerId(customer.id);
        reportInfo({
          title: 'Archive undone',
          description: `${customer.name} is still active.`,
        });
        reportSuccess({
          scope: 'account-edit',
          title: 'Account restored',
          description: customer.name,
          statusMessage: 'Delete canceled.',
          highlightId: customer.id,
        });
      },
    });

  const { pendingIds: pendingContactDeleteIds, scheduleDelete: scheduleContactDelete } =
    useUndoableDelete<{ id: string; customerId: string; name: string }>({
      onCommit: async (contact) => {
        await deleteContactMutation.mutateAsync({
          customerId: contact.customerId,
          contactId: contact.id,
        });
        reportSuccess({
          scope: 'contacts',
          title: 'Contact archived',
          description: contact.name,
          statusMessage: 'Archive completed successfully.',
        });
        await invalidate();
      },
      onCommitError: (error) =>
        reportError({
          scope: 'contacts',
          title: 'Contact archive failed',
          error,
          fallbackMessage: 'Contact delete failed.',
        }),
      onUndo: (contact) => {
        reportInfo({
          title: 'Archive undone',
          description: `${contact.name} is still active.`,
        });
        reportSuccess({
          scope: 'contacts',
          title: 'Contact restored',
          description: contact.name,
          statusMessage: 'Delete canceled.',
          highlightId: contact.id,
        });
      },
    });

  const customerItems = (customersQuery.data?.items ?? []).filter(
    (item) => !pendingCustomerDeleteIds.includes(item.id),
  );
  const selectedCustomer = useMemo(
    () => customerItems.find((item) => item.id === selectedCustomerId) ?? null,
    [customerItems, selectedCustomerId],
  );
  const contactItems = (contactsQuery.data?.items ?? []).filter(
    (item) => !pendingContactDeleteIds.includes(item.id),
  );
  const noteItems = notesQuery.data?.items ?? [];

  useEffect(() => {
    const items = customerItems;
    if (!items.length) {
      setSelectedCustomerId(null);
      return;
    }

    if (!selectedCustomerId || !items.some((item) => item.id === selectedCustomerId)) {
      setSelectedCustomerId(items[0].id);
    }
  }, [customerItems, selectedCustomerId]);

  useEffect(() => {
    setContactsPage(1);
    setNotesPage(1);
  }, [selectedCustomerId]);

  useEffect(() => {
    const customer = customerDetailQuery.data ?? selectedCustomer;

    if (!customer) {
      return;
    }

    setEditForm({
      name: customer.name,
      email: customer.email ?? '',
      phone: customer.phone ?? '',
      source: customer.source ?? DEFAULT_CUSTOMER_SOURCE,
    });
  }, [customerDetailQuery.data, selectedCustomer]);

  const activeCustomer = customerDetailQuery.data ?? selectedCustomer;

  return (
    <div className="page-grid">
      <PageHeader
        title="Accounts"
        description={`${customersQuery.data?.total ?? 0} accounts in this workspace.`}
        actions={
          <Input
            placeholder="Search accounts"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        }
      />

      <div className="resource-layout">
        <Card className="resource-list">
          <div className="card-header">
            <div>
              <h2 className="card-title">Create account</h2>
              <p className="card-copy">Creates a company-type customer account.</p>
            </div>
          </div>

          <form
            className="form-stack"
            onSubmit={(event) => {
              event.preventDefault();
              createMutation.mutate({
                name: createForm.name,
                email: createForm.email || undefined,
                phone: createForm.phone || undefined,
                source: createForm.source,
              });
            }}
          >
            <label className="form-row">
              <span>Name</span>
              <Input
                value={createForm.name}
                onChange={(event) =>
                  setCreateForm((current) => ({ ...current, name: event.target.value }))
                }
              />
            </label>
            <label className="form-row">
              <span>Email</span>
              <Input
                value={createForm.email}
                onChange={(event) =>
                  setCreateForm((current) => ({ ...current, email: event.target.value }))
                }
              />
            </label>
            <label className="form-row">
              <span>Phone</span>
              <Input
                value={createForm.phone}
                onChange={(event) =>
                  setCreateForm((current) => ({ ...current, phone: event.target.value }))
                }
              />
            </label>
            <label className="form-row">
              <span>Source</span>
              <select
                className="input"
                value={createForm.source}
                onChange={(event) =>
                  setCreateForm((current) => ({
                    ...current,
                    source: event.target.value as CustomerSource,
                  }))
                }
              >
                {CUSTOMER_SOURCE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <Button type="submit" disabled={createMutation.isPending}>
              Create account
            </Button>
            <ActionStatus status={statusMap['account-create']} />
          </form>

          {customerItems.length ? (
            <div className="list">
              {customerItems.map((customer) => (
                <button
                  key={customer.id}
                  type="button"
                  className={`list-item selectable-card${customer.id === selectedCustomerId ? ' selected-card' : ''}${customer.id === highlightedId ? ' feedback-highlight' : ''}`}
                  onClick={() => setSelectedCustomerId(customer.id)}
                >
                  <div>
                    <p className="list-item-title">{customer.name}</p>
                    <p className="list-item-copy">
                      {customer.email ?? 'No email'} | {customer.phone ?? 'No phone'} |{' '}
                      {formatCustomerSourceLabel(customer.source)}
                    </p>
                  </div>
                  <div className="helper-text">{customer.type}</div>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty-state">No accounts are available yet.</div>
          )}

          <PaginationControls
            page={customersQuery.data?.page ?? page}
            limit={customersQuery.data?.limit ?? DEFAULT_PAGE_SIZE}
            total={customersQuery.data?.total ?? 0}
            totalPages={customersQuery.data?.totalPages ?? 0}
            itemLabel="accounts"
            onPageChange={setPage}
          />
        </Card>

        <Card className="resource-detail">
          {activeCustomer ? (
            <div className="stack">
              <div className="card-header">
                <div>
                  <h2 className="card-title">{activeCustomer.name}</h2>
                  <p className="card-copy">
                    Created: {formatDate(activeCustomer.createdAt)} | Source:{' '}
                    {formatCustomerSourceLabel(activeCustomer.source)}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  onClick={() =>
                    scheduleCustomerDelete(
                      {
                        id: activeCustomer.id,
                        name: activeCustomer.name,
                      },
                      'Account',
                    )
                  }
                  disabled={
                    deleteMutation.isPending || pendingCustomerDeleteIds.includes(activeCustomer.id)
                  }
                >
                  {pendingCustomerDeleteIds.includes(activeCustomer.id)
                    ? 'Undo available...'
                    : 'Archive account'}
                </Button>
              </div>

              <form
                className="form-stack"
                onSubmit={(event) => {
                  event.preventDefault();
                  updateMutation.mutate({ id: activeCustomer.id, input: editForm });
                }}
              >
                <label className="form-row">
                  <span>Name</span>
                  <Input
                    value={editForm.name}
                    onChange={(event) =>
                      setEditForm((current) => ({ ...current, name: event.target.value }))
                    }
                  />
                </label>
                <label className="form-row">
                  <span>Email</span>
                  <Input
                    value={editForm.email}
                    onChange={(event) =>
                      setEditForm((current) => ({ ...current, email: event.target.value }))
                    }
                  />
                </label>
                <label className="form-row">
                  <span>Phone</span>
                  <Input
                    value={editForm.phone}
                    onChange={(event) =>
                      setEditForm((current) => ({ ...current, phone: event.target.value }))
                    }
                  />
                </label>
                <label className="form-row">
                  <span>Source</span>
                  <select
                    className="input"
                    value={editForm.source}
                    onChange={(event) =>
                      setEditForm((current) => ({
                        ...current,
                        source: event.target.value as CustomerSource,
                      }))
                    }
                  >
                    {CUSTOMER_SOURCE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <Button type="submit" disabled={updateMutation.isPending}>
                  Save account
                </Button>
                <ActionStatus status={statusMap['account-edit']} />
              </form>

              <div className="page-grid page-grid-2">
                <Card>
                  <div className="card-header">
                    <div>
                      <h3 className="card-title">Contacts</h3>
                      <p className="card-copy">Primary and secondary contacts linked to this account.</p>
                    </div>
                  </div>

                  <form
                    className="form-stack"
                    onSubmit={(event) => {
                      event.preventDefault();
                      createContactMutation.mutate({
                        id: activeCustomer.id,
                        input: contactForm,
                      });
                    }}
                  >
                    <div className="form-grid">
                      <label className="form-row">
                        <span>First name</span>
                        <Input
                          value={contactForm.firstName}
                          onChange={(event) =>
                            setContactForm((current) => ({
                              ...current,
                              firstName: event.target.value,
                            }))
                          }
                        />
                      </label>
                      <label className="form-row">
                        <span>Last name</span>
                        <Input
                          value={contactForm.lastName}
                          onChange={(event) =>
                            setContactForm((current) => ({
                              ...current,
                              lastName: event.target.value,
                            }))
                          }
                        />
                      </label>
                    </div>

                    <div className="form-grid">
                      <label className="form-row">
                        <span>Email</span>
                        <Input
                          value={contactForm.email}
                          onChange={(event) =>
                            setContactForm((current) => ({
                              ...current,
                              email: event.target.value,
                            }))
                          }
                        />
                      </label>
                      <label className="form-row">
                        <span>Phone</span>
                        <Input
                          value={contactForm.phone}
                          onChange={(event) =>
                            setContactForm((current) => ({
                              ...current,
                              phone: event.target.value,
                            }))
                          }
                        />
                      </label>
                    </div>

                    <label className="form-row">
                      <span>Title</span>
                      <Input
                        value={contactForm.title}
                        onChange={(event) =>
                          setContactForm((current) => ({
                            ...current,
                            title: event.target.value,
                          }))
                        }
                      />
                    </label>

                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={contactForm.isPrimary}
                        onChange={(event) =>
                          setContactForm((current) => ({
                            ...current,
                            isPrimary: event.target.checked,
                          }))
                        }
                      />
                      <span>Primary contact</span>
                    </label>

                    <Button type="submit" disabled={createContactMutation.isPending}>
                      Add contact
                    </Button>
                    <ActionStatus status={statusMap.contacts} />
                  </form>

                  {contactItems.length ? (
                    <div className="list">
                      {contactItems.map((contact) => (
                        <div
                          key={contact.id}
                          className={`list-item${contact.id === highlightedId ? ' feedback-highlight' : ''}`}
                        >
                          <div>
                            <p className="list-item-title">
                              {contact.firstName} {contact.lastName ?? ''}
                            </p>
                            <p className="list-item-copy">
                              {contact.email ?? 'No email'} | {contact.phone ?? 'No phone'}
                            </p>
                          </div>
                          <div className="inline-actions">
                            {!contact.isPrimary ? (
                              <Button
                                variant="ghost"
                                onClick={() =>
                                  makePrimaryMutation.mutate({
                                    customerId: activeCustomer.id,
                                    contactId: contact.id,
                                  })
                                }
                              >
                                Make primary
                              </Button>
                            ) : null}
                            <Button
                              variant="ghost"
                              onClick={() =>
                                scheduleContactDelete(
                                  {
                                    id: contact.id,
                                    customerId: activeCustomer.id,
                                    name: formatContactName(contact),
                                  },
                                  'Contact',
                                )
                              }
                              disabled={
                                deleteContactMutation.isPending ||
                                pendingContactDeleteIds.includes(contact.id)
                              }
                            >
                              {pendingContactDeleteIds.includes(contact.id)
                                ? 'Undo available...'
                                : 'Delete'}
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="empty-state">No contacts are linked yet.</div>
                  )}

                  <PaginationControls
                    page={contactsQuery.data?.page ?? contactsPage}
                    limit={contactsQuery.data?.limit ?? DEFAULT_PAGE_SIZE}
                    total={contactsQuery.data?.total ?? 0}
                    totalPages={contactsQuery.data?.totalPages ?? 0}
                    itemLabel="contacts"
                    onPageChange={setContactsPage}
                  />
                </Card>

                <Card>
                  <div className="card-header">
                    <div>
                      <h3 className="card-title">Notes</h3>
                      <p className="card-copy">Customer-scoped notes managed by /notes.</p>
                    </div>
                  </div>

                  <form
                    className="form-stack"
                    onSubmit={(event) => {
                      event.preventDefault();
                      createNoteMutation.mutate({
                        entityId: activeCustomer.id,
                        content: noteContent,
                      });
                    }}
                  >
                    <textarea
                      className="input textarea"
                      value={noteContent}
                      onChange={(event) => setNoteContent(event.target.value)}
                    />
                    <Button type="submit" disabled={createNoteMutation.isPending}>
                      Add note
                    </Button>
                    <ActionStatus status={statusMap.notes} />
                  </form>

                  {noteItems.length ? (
                    <div className="list">
                      {noteItems.map((note) => (
                        <div
                          key={note.id}
                          className={`list-item${note.id === highlightedId ? ' feedback-highlight' : ''}`}
                        >
                          <div>
                            <p className="list-item-title">{note.title ?? note.type}</p>
                            <p className="list-item-copy">{note.content}</p>
                          </div>
                          <div className="helper-text">{formatDate(note.activityAt)}</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="empty-state">No notes are linked yet.</div>
                  )}

                  <PaginationControls
                    page={notesQuery.data?.page ?? notesPage}
                    limit={notesQuery.data?.limit ?? DEFAULT_PAGE_SIZE}
                    total={notesQuery.data?.total ?? 0}
                    totalPages={notesQuery.data?.totalPages ?? 0}
                    itemLabel="notes"
                    onPageChange={setNotesPage}
                  />
                </Card>
              </div>
            </div>
          ) : (
            <div className="empty-state">Select an account to inspect its details.</div>
          )}
        </Card>
      </div>
    </div>
  );
}

function formatContactName(contact: {
  firstName: string;
  lastName?: string | null;
}) {
  const name = [contact.firstName, contact.lastName].filter(Boolean).join(' ').trim();
  return name || 'Contact';
}
