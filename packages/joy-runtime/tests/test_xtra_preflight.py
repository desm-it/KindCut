import json, subprocess, sys, unittest
from pathlib import Path
runtime = Path(__file__).resolve().parents[1]/'runtime'
sys.path.insert(0,str(runtime))

class OfflineTests(unittest.TestCase):
    def test_worker(self):
        for args, expected in [([], 'firmware-required'), (['8.6'], 'ready'), (['999'], 'firmware-mismatch'), (['8.489999771118164'], 'firmware-mismatch'), (['nan'], 'invalid-selector')]:
            run = subprocess.run([sys.executable,str(runtime/'worker.py'),'--xtra-preflight',*args],capture_output=True,timeout=8)
            self.assertEqual(run.returncode,0)
            self.assertEqual(json.loads(run.stdout),dict(result=expected, machine=19, hardwareAccess=False, provisioned=False))

    def test_missing_record_is_not_ready(self):
        from xtra_profile import check, SOURCE
        profile=json.loads(SOURCE.read_bytes())
        del profile['initializationRecords'][0]['rawBase64']
        self.assertEqual(check(profile,8.6),'invalid-profile')

    def test_xtra_read_only_session(self):
        from unittest.mock import Mock, patch
        from worker import RuntimeService
        transport=Mock()
        service=RuntimeService(platform='darwin',transport_factory=lambda _:transport)
        status=dict(status_byte_1=0,status_byte_2=0,extra_u16_raw=0,extra_u16_native=0,value_be32=0)
        with patch('worker.JoyInitializer') as init, patch('worker.control_mat') as mat:
            session=init.return_value
            session.initialize.return_value=Mock(selector=8.6,material_record_index=0,used_fallback=False,status=status)
            session.query_status.return_value=status
            reply=service.handle(dict(op='connect',profileId='cricut-joy-xtra',hardwareApproved=True,
                                      cryptoResetApproved=True,address='00:11:22:33:44:55'))
            self.assertEqual(init.call_args.kwargs['machine_type'],19)
            self.assertEqual(reply['machine'],'cricut_joy_xtra')
            for op in ('mat','job','loading','calibration'):
                with self.subTest(op=op), self.assertRaisesRegex(PermissionError,'read-only'):
                    service.handle(dict(op=op,action='load',motionApproved=True))
            mat.assert_not_called()
            with self.assertRaisesRegex(PermissionError,'read-only'):
                with service.retained_load_scope(motion_approved=True,blade_removed_confirmed=True):
                    self.fail('unexpected load')
            self.assertEqual(service.handle({'op':'status'}),reply)
            service.handle({'op':'disconnect'})
            session.close.assert_called_once()
            self.assertIsNone(service.session)

    def test_isolation(self):
        from xtra_profile import check
        from device_profile import load_joy_profile
        self.assertEqual(load_joy_profile().record_count,2)
        profile=json.loads((runtime/'profiles/cricut-joy-xtra.json').read_bytes())
        for patch in [{'machine':12},{'protocol':'unknown'},{'initializationRecords':[]},{'capabilities':{'cuts':True}},{'profileId':'cricut-joy'}]:
            self.assertEqual(check({**profile,**patch},8.6),'invalid-profile')
