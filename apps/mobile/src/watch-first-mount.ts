// Its own file: imports run first, so a call in entry.ts would come after the router has started.
import { watchFirstMount } from '@/services/first-mount';

watchFirstMount();
