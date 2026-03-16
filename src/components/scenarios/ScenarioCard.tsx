import { useMemo, useState } from 'react';
import type { CSSProperties, FC } from 'react';
import { Button } from '../Button';
import { TransactionHash } from '../TransactionHash';
import type {
  ScenarioDefinition,
  ScenarioExecutionContext,
  ScenarioInputValues,
  ScenarioResult,
  ScenarioRunMode,
} from '../../scenarios/types';

interface ScenarioCardProps {
  definition: ScenarioDefinition;
  context: ScenarioExecutionContext;
  lastResult?: ScenarioResult;
  onResult: (scenarioId: ScenarioDefinition['id'], result: ScenarioResult) => void;
  fixturesReady: boolean;
}

const cardStyle: CSSProperties = {
  border: '1px solid #ccc',
  borderRadius: '8px',
  boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)',
  textAlign: 'left',
};

const headerStyle: CSSProperties = {
  color: '#ffffff',
  backgroundColor: '#512da8',
  padding: '0.5rem 1rem',
  borderTopLeftRadius: '8px',
  borderTopRightRadius: '8px',
};

const contentStyle: CSSProperties = {
  padding: '1rem',
};

const fieldContainerStyle: CSSProperties = {
  marginBottom: '0.75rem',
};

const fieldStyle: CSSProperties = {
  width: '100%',
  padding: '0.5rem',
  marginTop: '0.25rem',
  boxSizing: 'border-box',
};

const codeBlockStyle: CSSProperties = {
  border: '2px solid #ccc',
  borderRadius: '4px',
  padding: '10px',
  whiteSpace: 'pre-wrap',
  wordBreak: 'break-all',
  maxHeight: '260px',
  overflow: 'auto',
  backgroundColor: '#f8f8f8',
  color: '#222',
};

const statusColorMap: Record<ScenarioResult['status'], string> = {
  success: '#2e7d32',
  error: '#c62828',
  unsupported: '#ef6c00',
};

const buildInitialValues = (definition: ScenarioDefinition): ScenarioInputValues => {
  const values: ScenarioInputValues = {};

  for (const field of definition.fields) {
    values[field.key] = field.defaultValue;
  }

  return values;
};

export const ScenarioCard: FC<ScenarioCardProps> = ({ definition, context, lastResult, onResult, fixturesReady }) => {
  const [inputValues, setInputValues] = useState<ScenarioInputValues>(() => buildInitialValues(definition));
  const [loadingMode, setLoadingMode] = useState<ScenarioRunMode | null>(null);

  const disableActions = definition.requiresConnection === false ? false : !context.wallet.connected;

  const missingCapabilityReason = useMemo(() => {
    for (const capability of definition.requires) {
      const status = context.capabilities[capability];
      if (!status.supported) {
        return status.reason ?? `${capability} is not supported.`;
      }
    }

    return undefined;
  }, [context.capabilities, definition.requires]);

  const handleInputChange = (key: string, value: string) => {
    setInputValues((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const run = async (mode: ScenarioRunMode) => {
    setLoadingMode(mode);

    try {
      const result = await definition.run({
        context,
        input: inputValues,
        mode,
      });
      onResult(definition.id, result);
    } finally {
      setLoadingMode(null);
    }
  };

  return (
    <div style={cardStyle} data-testid={definition.cardTestId}>
      <div style={headerStyle}>
        <h3 style={{ margin: 0 }}>{definition.title}</h3>
      </div>
      <div style={contentStyle}>
        <p style={{ marginTop: 0 }}>{definition.description}</p>

        {definition.highRisk ? (
          <p style={{ color: '#c62828', fontSize: '0.9rem' }}>
            High-risk scenario: default run is sign-only and does not broadcast account permission updates.
          </p>
        ) : null}

        {definition.fields.map((field) => {
          if (field.type === 'select') {
            return (
              <div key={field.key} style={fieldContainerStyle}>
                <label htmlFor={`${definition.id}-${field.key}`}>{field.label}:</label>
                <select
                  id={`${definition.id}-${field.key}`}
                  data-testid={field.testId}
                  value={inputValues[field.key] ?? ''}
                  onChange={(event) => {
                    handleInputChange(field.key, event.target.value);
                  }}
                  style={fieldStyle}
                >
                  {field.options?.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            );
          }

          if (field.type === 'textarea') {
            return (
              <div key={field.key} style={fieldContainerStyle}>
                <label htmlFor={`${definition.id}-${field.key}`}>{field.label}:</label>
                <textarea
                  id={`${definition.id}-${field.key}`}
                  data-testid={field.testId}
                  value={inputValues[field.key] ?? ''}
                  onChange={(event) => {
                    handleInputChange(field.key, event.target.value);
                  }}
                  placeholder={field.placeholder}
                  style={{
                    ...fieldStyle,
                    minHeight: '80px',
                  }}
                />
              </div>
            );
          }

          return (
            <div key={field.key} style={fieldContainerStyle}>
              <label htmlFor={`${definition.id}-${field.key}`}>{field.label}:</label>
              <input
                id={`${definition.id}-${field.key}`}
                data-testid={field.testId}
                type={field.type}
                value={inputValues[field.key] ?? ''}
                onChange={(event) => {
                  handleInputChange(field.key, event.target.value);
                }}
                placeholder={field.placeholder}
                min={field.min}
                step={field.step}
                style={fieldStyle}
              />
            </div>
          );
        })}

        <div style={{ marginBottom: '0.75rem', fontSize: '0.875rem' }}>
          <strong>Wallet:</strong> {context.walletName}
          <br />
          <strong>Network:</strong> {context.networkKey} ({context.chainId})
          <br />
          <strong>Fixtures:</strong> {fixturesReady ? 'Ready' : 'Missing / Invalid'}
        </div>

        {missingCapabilityReason ? (
          <p style={{ color: '#ef6c00', marginTop: 0, marginBottom: '0.75rem' }}>{missingCapabilityReason}</p>
        ) : null}

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <Button
            data-testid={definition.signButtonTestId}
            onClick={() => {
              void run('signOnly');
            }}
            disabled={disableActions || loadingMode !== null}
            loading={loadingMode === 'signOnly'}
          >
            Sign{definition.supportsBroadcast ? ' Transaction' : ''}
          </Button>

          {definition.supportsBroadcast && definition.sendButtonTestId ? (
            <Button
              data-testid={definition.sendButtonTestId}
              onClick={() => {
                void run('signAndSend');
              }}
              disabled={disableActions || loadingMode !== null}
              loading={loadingMode === 'signAndSend'}
            >
              Sign and Send
            </Button>
          ) : null}
        </div>

        {lastResult ? (
          <div style={{ marginTop: '1rem' }}>
            <div
              style={{
                marginBottom: '0.5rem',
                color: statusColorMap[lastResult.status],
                fontWeight: 700,
              }}
              data-testid={definition.statusTestId}
            >
              {lastResult.status.toUpperCase()}
            </div>

            {lastResult.unsupportedReason ? <p style={{ marginTop: 0 }}>{lastResult.unsupportedReason}</p> : null}

            {lastResult.error ? (
              <p style={{ marginTop: 0, color: '#c62828' }}>
                {lastResult.error.name ? `${lastResult.error.name}: ` : ''}
                {lastResult.error.message}
              </p>
            ) : null}

            <pre data-testid={definition.resultTestId} style={codeBlockStyle}>
              {JSON.stringify(lastResult, null, 2)}
            </pre>

            {lastResult.txid && definition.txHashTestId ? (
              <div style={{ marginTop: '0.75rem' }}>
                <TransactionHash testId={definition.txHashTestId} hash={lastResult.txid} />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
};
