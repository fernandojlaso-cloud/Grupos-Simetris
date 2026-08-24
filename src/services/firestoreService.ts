import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  getDocs,
  writeBatch,
  query,
  limit,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Project, AccountCategory, Transaction, BudgetEstimate } from '../types';
import {
  INITIAL_PROJECTS,
  INITIAL_CATEGORIES,
  INITIAL_TRANSACTIONS,
  INITIAL_BUDGETS,
} from '../data/initialData';

const COLLECTIONS = {
  PROJECTS: 'projects',
  CATEGORIES: 'categories',
  TRANSACTIONS: 'transactions',
  BUDGETS: 'budgets',
};

// Seed initial data to Firestore if database is fresh/empty or missing contractor categories
export async function initializeFirestoreData(): Promise<void> {
  try {
    const projectsSnap = await getDocs(query(collection(db, COLLECTIONS.PROJECTS), limit(1)));
    if (projectsSnap.empty) {
      console.log('Fresh Firestore detected. Seeding initial Grupo SimetriS data...');

      // Seed Projects
      const projectBatch = writeBatch(db);
      INITIAL_PROJECTS.forEach((p) => {
        projectBatch.set(doc(db, COLLECTIONS.PROJECTS, p.id), p);
      });
      await projectBatch.commit();

      // Seed Categories
      const categoryBatch = writeBatch(db);
      INITIAL_CATEGORIES.forEach((c) => {
        categoryBatch.set(doc(db, COLLECTIONS.CATEGORIES, c.id), c);
      });
      await categoryBatch.commit();

      // Seed Budgets
      const budgetBatch = writeBatch(db);
      INITIAL_BUDGETS.forEach((b) => {
        budgetBatch.set(doc(db, COLLECTIONS.BUDGETS, b.id), b);
      });
      await budgetBatch.commit();

      // Seed Transactions in chunks (due to Firestore 500 limit per batch)
      const chunkSize = 250;
      for (let i = 0; i < INITIAL_TRANSACTIONS.length; i += chunkSize) {
        const chunk = INITIAL_TRANSACTIONS.slice(i, i + chunkSize);
        const txBatch = writeBatch(db);
        chunk.forEach((tx) => {
          txBatch.set(doc(db, COLLECTIONS.TRANSACTIONS, tx.id), tx);
        });
        await txBatch.commit();
      }

      console.log('Initial Firestore seeding complete!');
      return;
    }

    // Database already exists: verify if contractor cost centers are present, if not, add them seamlessly
    const catSnaps = await getDocs(collection(db, COLLECTIONS.CATEGORIES));
    const existingCatIds = new Set<string>();
    catSnaps.forEach((d) => existingCatIds.add(d.id));

    const missingCategories = INITIAL_CATEGORIES.filter((c) => !existingCatIds.has(c.id));
    if (missingCategories.length > 0) {
      console.log(`Syncing ${missingCategories.length} new contractor cost centers to Firestore...`);
      const syncBatch = writeBatch(db);
      missingCategories.forEach((c) => {
        syncBatch.set(doc(db, COLLECTIONS.CATEGORIES, c.id), c);
      });
      await syncBatch.commit();
    }

    // Check missing contractor budgets
    const budgetSnaps = await getDocs(collection(db, COLLECTIONS.BUDGETS));
    const existingBudgetIds = new Set<string>();
    budgetSnaps.forEach((d) => existingBudgetIds.add(d.id));

    const missingBudgets = INITIAL_BUDGETS.filter((b) => !existingBudgetIds.has(b.id));
    if (missingBudgets.length > 0) {
      console.log(`Syncing ${missingBudgets.length} contractor budget items to Firestore...`);
      const budgetSyncBatch = writeBatch(db);
      missingBudgets.forEach((b) => {
        budgetSyncBatch.set(doc(db, COLLECTIONS.BUDGETS, b.id), b);
      });
      await budgetSyncBatch.commit();
    }
  } catch (error) {
    console.error('Error during Firestore data seeding/syncing:', error);
  }
}

// --------------------------------------------------------------------------
// Real-time Subscriptions (onSnapshot)
// --------------------------------------------------------------------------

export function subscribeToProjects(callback: (projects: Project[]) => void) {
  const q = collection(db, COLLECTIONS.PROJECTS);
  return onSnapshot(q, (snapshot) => {
    const list: Project[] = [];
    snapshot.forEach((docSnap) => {
      list.push({ id: docSnap.id, ...(docSnap.data() as Omit<Project, 'id'>) });
    });
    callback(list);
  }, (error) => {
    console.error('Error in projects subscription:', error);
  });
}

export function subscribeToCategories(callback: (categories: AccountCategory[]) => void) {
  const q = collection(db, COLLECTIONS.CATEGORIES);
  return onSnapshot(q, (snapshot) => {
    const list: AccountCategory[] = [];
    snapshot.forEach((docSnap) => {
      list.push({ id: docSnap.id, ...(docSnap.data() as Omit<AccountCategory, 'id'>) });
    });
    callback(list);
  }, (error) => {
    console.error('Error in categories subscription:', error);
  });
}

export function subscribeToTransactions(callback: (transactions: Transaction[]) => void) {
  const q = collection(db, COLLECTIONS.TRANSACTIONS);
  return onSnapshot(q, (snapshot) => {
    const list: Transaction[] = [];
    snapshot.forEach((docSnap) => {
      list.push({ id: docSnap.id, ...(docSnap.data() as Omit<Transaction, 'id'>) });
    });
    callback(list);
  }, (error) => {
    console.error('Error in transactions subscription:', error);
  });
}

export function subscribeToBudgets(callback: (budgets: BudgetEstimate[]) => void) {
  const q = collection(db, COLLECTIONS.BUDGETS);
  return onSnapshot(q, (snapshot) => {
    const list: BudgetEstimate[] = [];
    snapshot.forEach((docSnap) => {
      list.push({ id: docSnap.id, ...(docSnap.data() as Omit<BudgetEstimate, 'id'>) });
    });
    callback(list);
  }, (error) => {
    console.error('Error in budgets subscription:', error);
  });
}

// --------------------------------------------------------------------------
// CRUD Operations: Projects
// --------------------------------------------------------------------------

export async function saveProjectToFirestore(project: Project): Promise<void> {
  await setDoc(doc(db, COLLECTIONS.PROJECTS, project.id), project, { merge: true });
}

export async function updateProjectInFirestore(id: string, updates: Partial<Project>): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.PROJECTS, id), updates);
}

export async function deleteProjectFromFirestore(id: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTIONS.PROJECTS, id));

  // Also clean up associated transactions and budgets
  try {
    const txSnap = await getDocs(collection(db, COLLECTIONS.TRANSACTIONS));
    const batch = writeBatch(db);
    let count = 0;
    txSnap.forEach((d) => {
      if (d.data().projectId === id) {
        batch.delete(d.ref);
        count++;
      }
    });

    const budgetSnap = await getDocs(collection(db, COLLECTIONS.BUDGETS));
    budgetSnap.forEach((d) => {
      if (d.data().projectId === id) {
        batch.delete(d.ref);
        count++;
      }
    });

    if (count > 0) {
      await batch.commit();
    }
  } catch (e) {
    console.warn('Cleanup of project sub-data error:', e);
  }
}

// --------------------------------------------------------------------------
// CRUD Operations: Categories
// --------------------------------------------------------------------------

export async function saveCategoryToFirestore(category: AccountCategory): Promise<void> {
  await setDoc(doc(db, COLLECTIONS.CATEGORIES, category.id), category, { merge: true });
}

export async function saveBatchCategoriesToFirestore(categories: AccountCategory[]): Promise<void> {
  const batch = writeBatch(db);
  categories.forEach((c) => {
    batch.set(doc(db, COLLECTIONS.CATEGORIES, c.id), c);
  });
  await batch.commit();
}

export async function updateCategoryInFirestore(id: string, updates: Partial<AccountCategory>): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.CATEGORIES, id), updates);
}

export async function deleteCategoryFromFirestore(id: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTIONS.CATEGORIES, id));
}

// --------------------------------------------------------------------------
// CRUD Operations: Transactions
// --------------------------------------------------------------------------

export async function saveTransactionToFirestore(transaction: Transaction): Promise<void> {
  await setDoc(doc(db, COLLECTIONS.TRANSACTIONS, transaction.id), transaction, { merge: true });
}

export async function saveBatchTransactionsToFirestore(transactions: Transaction[]): Promise<void> {
  const chunkSize = 250;
  for (let i = 0; i < transactions.length; i += chunkSize) {
    const chunk = transactions.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    chunk.forEach((t) => {
      batch.set(doc(db, COLLECTIONS.TRANSACTIONS, t.id), t);
    });
    await batch.commit();
  }
}

export async function updateTransactionInFirestore(id: string, updates: Partial<Transaction>): Promise<void> {
  await updateDoc(doc(db, COLLECTIONS.TRANSACTIONS, id), updates);
}

export async function deleteTransactionFromFirestore(id: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTIONS.TRANSACTIONS, id));
}

// --------------------------------------------------------------------------
// CRUD Operations: Budgets
// --------------------------------------------------------------------------

export async function saveBudgetToFirestore(budget: BudgetEstimate): Promise<void> {
  await setDoc(doc(db, COLLECTIONS.BUDGETS, budget.id), budget, { merge: true });
}
