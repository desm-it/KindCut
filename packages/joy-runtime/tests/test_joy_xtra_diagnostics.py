import unittest

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'runtime'))
from joy_xtra_diagnostics import run_paired_xtra, run_xtra_diagnostics


class PairedXtraTests(unittest.TestCase):
    def test_discovery_modes_do_not_overlap(self):
        from unittest.mock import patch
        from joy_load_test import discover_devices
        with patch('joy_load_test.subprocess.run') as run:
            run.return_value.stdout = '{"ok":true,"devices":[]}'
            discover_devices()
            self.assertEqual(run.call_args.args[0][-1], '--devices')
            discover_devices(include_xtra=True)
            self.assertEqual(run.call_args.args[0][-1], '--joy-family')

    def test_selects_xtra_only_and_sends_one_firmware_query(self):
        sent = []
        closed = []
        class Transport:
            def open(self): pass
            def close(self): closed.append(True)
            def write(self, data, timeout):
                sent.append(data)
                return len(data)
            def read(self, size, timeout): return clear_frame(bytes.fromhex('000001fe0008'))
        joy = dict(name='Joy-123', address='00:11:22:33:44:55', paired=True, connected=False)
        xtra = dict(joy, name='Cricut Joy Xtra-456', address='00:11:22:33:44:66')
        selected = []
        def make(address):
            selected.append(address)
            return Transport()
        report = run_paired_xtra('firmware', devices=lambda: [joy, xtra], transport_for=make)
        self.assertEqual(selected, [xtra['address']])
        self.assertEqual(sent, [clear_frame(bytes.fromhex('12000000'))])
        self.assertEqual(closed, [True])
        self.assertEqual(report['result'], 'reply-unverified')
        self.assertEqual(report['receivedBytes'], 6)
        self.assertEqual(report['firmwareFormat'], 'legacy6')
        self.assertEqual(report['firmwareSelector'], 0.00800051)
        self.assertFalse(report['archivedSelectorMatch'])
        self.assertEqual((report['component_i32'], report['component_u32']), (8, 510))

    def test_encrypted_preflight_stops_without_a_supported_profile(self):
        report = run_paired_xtra('encrypted-session',
                                 devices=lambda: self.fail('no discovery before a profile exists'),
                                 transport_for=lambda _: self.fail('unexpected open'))
        self.assertEqual(report, {'result': 'firmware-required'})

    def test_original_joy_is_never_opened(self):
        joy = dict(name='Joy-123', address='00:11:22:33:44:55', paired=True, connected=False)
        report = run_paired_xtra('status', devices=lambda: [joy],
                                 transport_for=lambda _: self.fail('unexpected open'))
        self.assertEqual(report, {'result': 'not-paired'})
from joy_protocol import clear_frame


class Peer:
    def __init__(self, replies):
        self.replies = list(replies)
        self.sent = []

    def exchange(self, frame, timeout):
        self.sent.append((frame, timeout))
        return self.replies.pop(0)


class JoyXtraDiagnosticsTests(unittest.TestCase):
    def test_runs_one_bounded_firmware_and_clear_status_exchange(self):
        peer = Peer([b'\x00\x06' + b'firmwr', b'\x00\x08' + b'\x60status!'])
        report = run_xtra_diagnostics(peer.exchange)
        self.assertEqual([frame for frame, _ in peer.sent], [clear_frame(bytes.fromhex('12000000')), clear_frame(bytes.fromhex('60000000'))])
        self.assertTrue(all(0 < timeout <= 5 for _, timeout in peer.sent))
        self.assertEqual(report['stages'], ['firmware_exchange', 'status_exchange'])
        self.assertFalse(report['firmware']['interpreted'])
        self.assertFalse(report['status']['interpreted'])
        self.assertEqual(report['outcome'], 'inconclusive_parser_unverified')

    def test_stops_after_firmware_failure_and_does_not_retry(self):
        calls = []
        def fail(frame, timeout):
            calls.append(frame)
            raise TimeoutError()
        report = run_xtra_diagnostics(fail)
        self.assertEqual(len(calls), 1)
        self.assertEqual(report['outcome'], 'failed')
        self.assertEqual(report['stages'], ['firmware_exchange_failed'])

    def test_rejects_bad_frame_without_sending_status(self):
        peer = Peer([b'bad'])
        report = run_xtra_diagnostics(peer.exchange)
        self.assertEqual(len(peer.sent), 1)
        self.assertEqual(report['outcome'], 'failed')
        self.assertEqual(report['stages'], ['firmware_exchange_failed'])

    def test_requires_transport_callback(self):
        with self.assertRaises((TypeError, ValueError)):
            run_xtra_diagnostics(None)


if __name__ == '__main__':
    unittest.main()
