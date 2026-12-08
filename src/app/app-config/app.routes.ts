import { Routes } from '@angular/router';
import { DashboardComponent } from '../components/dashboard/dashboard.component';
import { LoginComponent } from '../components/login/login.component';
import { authGuard } from './auth.guard';

export const routes: Routes = [
  { path: '', component: LoginComponent, pathMatch: 'full' },
  {
    path: '',
    canActivateChild: [authGuard],
    children: [{ path: 'dashboard', component: DashboardComponent }],
  },
  { path: '**', redirectTo: '' },
];
