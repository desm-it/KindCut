"""One-shot, inert-peer Joy Xtra firmware and clear-status diagnostics.

Uses the established two-byte Joy frame envelope. Xtra reply semantics are
unverified, so this intentionally returns bounded stage results only; it does
not initialize crypto, interpret firmware/status fields, retry, or touch hardware.
"""
from joy_protocol import MAX_PAYLOAD, clear_frame

FIRMWARE_REQUEST = clear_frame(bytes.fromhex('12000000'))
STATUS_REQUEST = clear_frame(bytes.fromhex('60000000'))
MAX_TIMEOUT_SECONDS = 5.0


def _valid_frame(frame):
    if not isinstance(frame, bytes) or len(frame) < 2 or len(frame) > MAX_PAYLOAD + 2:
        return False
    header = int.from_bytes(frame[:2], 'big')
    return not (header & 0x8000) and header == len(frame) - 2


def run_xtra_diagnostics(exchange, *, timeout=2.0, operation=None):
    """Perform exactly firmware then clear status via injected ``exchange``.

    ``exchange(frame, timeout)`` must return one complete original-Joy framed
    reply. No transport is constructed here, making hardware access impossible
    unless a caller explicitly injects a transport callback.
    """
    if not callable(exchange):
        raise ValueError('An injected transport exchange callback is required')
    if type(timeout) not in (int, float) or not 0 < timeout <= MAX_TIMEOUT_SECONDS:
        raise ValueError('Timeout must be within (0, 5] seconds')
    stages = []
    results = []
    commands = {'firmware': FIRMWARE_REQUEST, 'status': STATUS_REQUEST}
    if operation is not None and operation not in commands:
        raise ValueError('Unsupported diagnostic operation')
    if operation is not None:
        try:
            reply = exchange(commands[operation], float(timeout))
            if not isinstance(reply, bytes) or not _valid_frame(reply) or len(reply) <= 2:
                return {'result': 'invalid-reply'}
            if operation == 'status' and (reply[2] != 0x60 or len(reply) < 11):
                return {'result': 'invalid-reply'}
            fields = {}
            if operation == 'firmware':
                from joy_protocol import parse_firmware
                try:
                    decoded = parse_firmware(reply[2:])
                except ValueError:
                    pass
                else:
                    fields = {k: decoded[k] for k in ('component_i32', 'component_u32')}
                    from materials import selector_version
                    selector = selector_version(**fields)
                    fields.update(firmwareFormat=decoded['format'], firmwareSelector=selector,
                                  archivedSelectorMatch=8.489999771118164 < selector < 999.0)
            return {'result': 'reply-unverified', 'receivedBytes': len(reply) - 2, **fields}
        except TimeoutError:
            return {'result': 'timeout'}
        except Exception:
            return {'result': 'exchange-failed'}
    for name, request in commands.items():
        try:
            reply = exchange(request, float(timeout))
            if not isinstance(reply, bytes) or not _valid_frame(reply):
                raise ValueError('Invalid or non-clear framed response')
        except Exception as error:
            stages.append(name + '_exchange_failed')
            return {
                'outcome': 'failed', 'stages': stages,
                'failureType': type(error).__name__, 'firmware': None,
                'status': None, 'hardwareTested': False,
            }
        stages.append(name + '_exchange')
        results.append({'receivedBytes': len(reply) - 2, 'interpreted': False})
    return {
        'outcome': 'inconclusive_parser_unverified', 'stages': stages,
        'firmware': results[0], 'status': results[1],
        'hardwareTested': False,
        'limitation': 'Joy Xtra firmware and clear-status reply parsers are unverified',
    }


def run_paired_xtra(operation, *, devices, transport_for):
    """Use exactly one paired Xtra; never pass a renderer-supplied address."""
    if operation == 'encrypted-session':
        from xtra_profile import preflight
        return {'result': preflight([])}
    import re
    from channel import FramedChannel
    if operation not in ('firmware', 'status'):
        return {'result': 'unsupported'}
    try:
        candidates = [d for d in devices() if isinstance(d, dict)
                      and d.get('paired') is True
                      and isinstance(d.get('name'), str)
                      and re.fullmatch(r'(?:Cricut[ -]+)?Joy[ -]+Xtra(?:[ -].*)?', d['name'], re.I)
                      and isinstance(d.get('address'), str)
                      and re.fullmatch(r'(?:[\da-f]{2}:){5}[\da-f]{2}', d['address'], re.I | re.ASCII)]
    except Exception:
        return {'result': 'discovery-failed'}
    if not candidates:
        return {'result': 'not-paired'}
    if len(candidates) != 1:
        return {'result': 'multiple-devices'}
    if candidates[0].get('connected') is not False:
        return {'result': 'device-busy'}
    transport = transport_for(candidates[0]['address'])
    try:
        try:
            transport.open()
        except Exception:
            return {'result': 'connection-failed'}
        channel = FramedChannel(transport)
        def exchange(frame, timeout):
            channel.send(frame, timeout=timeout)
            return channel.receive(timeout, require_encrypted=False)
        return run_xtra_diagnostics(exchange, operation=operation)
    finally:
        transport.close()
