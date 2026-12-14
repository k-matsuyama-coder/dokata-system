export type DashboardContract = {
  id: string;
  name: string;
  status: string | null;
  contract_end_date: string;
  remaining_days: number;
};

export type DashboardInquiry = {
  id: string;
  organization_name: string;
  user_name: string;
  category: string;
  subject: string;
  created_at: string;
};

export type SuperAdminDashboard = {
  today: string;

  counts: {
    active: number;
    trial: number;
    pendingInquiries: number;
    expiringContracts: number;
    expiredContracts: number;
  };

  pendingInquiries: DashboardInquiry[];
  expiringContracts: DashboardContract[];
  expiredContracts: DashboardContract[];
};