import React from 'react';
import { PageKey } from '../types';
import { AgentArchitecture } from '../components/architecture/AgentArchitecture';

interface MultiAgentNetworkPageProps {
  refreshTick: number;
  onSelectAgent: (id: string) => void;
  onNavigate: (page: PageKey) => void;
}

export const MultiAgentNetworkPage: React.FC<MultiAgentNetworkPageProps> = ({
  refreshTick,
  onSelectAgent,
  onNavigate,
}) => {
  return (
    <AgentArchitecture
      refreshTick={refreshTick}
      onSelectFullAgentProfile={onSelectAgent}
      onNavigate={onNavigate}
    />
  );
};
