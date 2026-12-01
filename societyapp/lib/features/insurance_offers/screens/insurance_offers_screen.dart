import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../app/theme/app_colors.dart';
import '../data/insurance_offers_api.dart';

class InsuranceOffersScreen extends StatefulWidget {
  const InsuranceOffersScreen({super.key,required this.accessToken,required this.onBack});
  final String accessToken;
  final VoidCallback onBack;
  @override
  State<InsuranceOffersScreen> createState()=>_InsuranceOffersScreenState();
}

class _InsuranceOffersScreenState extends State<InsuranceOffersScreen> {
  int _tab=0; bool _loading=true; String? _error; List<Map<String,dynamic>> _offers=[]; List<Map<String,dynamic>> _requests=[];
  final Set<String> _submitting={}; final Set<String> _cancelling={};
  @override void initState(){super.initState();_load();}
  Future<void> _load() async {setState(()=>_loading=true);try{final data=await Future.wait([InsuranceOffersApi.offers(widget.accessToken),InsuranceOffersApi.requests(widget.accessToken)]);if(!mounted)return;setState((){_offers=data[0];_requests=data[1];_error=null;});}catch(error){if(mounted)setState(()=>_error=error.toString().replaceFirst('Exception: ',''));}finally{if(mounted)setState(()=>_loading=false);}}
  String _value(Map<String,dynamic> data,String key,[String fallback=''])=>(data[key]?.toString().trim().isNotEmpty??false)?data[key].toString():fallback;
  String _title(String value)=>value.replaceAll('_',' ').toLowerCase().split(' ').map((x)=>x.isEmpty?x:'${x[0].toUpperCase()}${x.substring(1)}').join(' ');
  String _date(Object? value){if(value==null)return 'Not specified';final parsed=DateTime.tryParse(value.toString());return parsed==null?'Not specified':'${parsed.day.toString().padLeft(2,'0')} ${_months[parsed.month-1]} ${parsed.year}';}
  static const _months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  Future<void> _requestCallback(Map<String,dynamic> offer) async {final id=_value(offer,'id');setState(()=>_submitting.add(id));try{await InsuranceOffersApi.requestCallback(widget.accessToken,id);if(!mounted)return;ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content:Text('Your callback request was submitted. You are not required to purchase a policy.')));await _load();setState(()=>_tab=1);}catch(error){if(mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(error.toString().replaceFirst('Exception: ',''))));}finally{if(mounted)setState(()=>_submitting.remove(id));}}
  Future<void> _cancel(Map<String,dynamic> request) async {final id=_value(request,'id');setState(()=>_cancelling.add(id));try{await InsuranceOffersApi.cancelRequest(widget.accessToken,id);await _load();}catch(error){if(mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(error.toString().replaceFirst('Exception: ',''))));}finally{if(mounted)setState(()=>_cancelling.remove(id));}}

  @override Widget build(BuildContext context)=>Scaffold(backgroundColor:const Color(0xFFF5F7FB),appBar:AppBar(backgroundColor:Colors.white,title:const Text('Insurance Offers'),leading:IconButton(onPressed:widget.onBack,icon:const Icon(Icons.arrow_back_rounded)),bottom:PreferredSize(preferredSize:const Size.fromHeight(52),child:Padding(padding:const EdgeInsets.fromLTRB(16,0,16,10),child:Row(children:[_tabButton('Available offers',0),const SizedBox(width:8),_tabButton('My requests',1)])))),body:_loading&&_offers.isEmpty&&_requests.isEmpty?const Center(child:CircularProgressIndicator(color:AppColors.indigo)):_error!=null&&_offers.isEmpty&&_requests.isEmpty?_errorState():RefreshIndicator(color:AppColors.indigo,onRefresh:_load,child:ListView(padding:const EdgeInsets.fromLTRB(16,18,16,32),children:[if(_error!=null)_errorBanner(),if(_tab==0)..._offerList() else ..._requestList()])));
  Widget _tabButton(String title,int index)=>Expanded(child:TextButton(onPressed:()=>setState(()=>_tab=index),style:TextButton.styleFrom(backgroundColor:_tab==index?const Color(0xFFEAEFFF):Colors.transparent,foregroundColor:_tab==index?AppColors.indigo:const Color(0xFF60708A),shape:RoundedRectangleBorder(borderRadius:BorderRadius.circular(11))),child:Text(title,style:const TextStyle(fontWeight:FontWeight.w700))));
  Widget _errorBanner()=>Container(margin:const EdgeInsets.only(bottom:12),padding:const EdgeInsets.all(12),decoration:BoxDecoration(color:const Color(0xFFFFF0EF),borderRadius:BorderRadius.circular(12)),child:Text(_error!,style:const TextStyle(color:Color(0xFF9E3835))));
  Widget _errorState()=>Center(child:Padding(padding:const EdgeInsets.all(32),child:Column(mainAxisSize:MainAxisSize.min,children:[const Icon(Icons.cloud_off_outlined,size:44,color:Color(0xFF8390A5)),const SizedBox(height:12),Text(_error!,textAlign:TextAlign.center),const SizedBox(height:14),FilledButton(onPressed:_load,child:const Text('Try again'))])));
  List<Widget> _offerList()=>_offers.isEmpty?[_empty('No insurance offers available','Published offers for your society will appear here.')]:_offers.map(_offerCard).toList();
  Widget _offerCard(Map<String,dynamic> offer)=>Container(margin:const EdgeInsets.only(bottom:14),padding:const EdgeInsets.all(17),decoration:BoxDecoration(color:Colors.white,borderRadius:BorderRadius.circular(18),border:Border.all(color:const Color(0xFFE2E8F1)),boxShadow:const [BoxShadow(color:Color(0x080F2745),blurRadius:12,offset:Offset(0,4))]),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Row(children:[if(_value(offer,'partner_verification_status')=='VERIFIED'&&_value(offer,'provider_logo_url').startsWith('https://'))ClipRRect(borderRadius:BorderRadius.circular(13),child:Image.network(_value(offer,'provider_logo_url'),width:44,height:44,fit:BoxFit.contain,errorBuilder:(_,__,___)=>_providerIcon()))else _providerIcon(),const SizedBox(width:11),Expanded(child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Text(_value(offer,'partner_name','Insurance provider'),style:const TextStyle(fontWeight:FontWeight.w700,color:Color(0xFF26354C))),Text(_title(_value(offer,'insurance_category','OTHER')),style:const TextStyle(color:Color(0xFF70809A),fontSize:12))])),if(_value(offer,'partner_verification_status')=='VERIFIED')const Icon(Icons.verified_rounded,color:Color(0xFF16845D),size:19)]),const SizedBox(height:14),Text(_value(offer,'title','Insurance offer'),style:const TextStyle(fontSize:18,fontWeight:FontWeight.w800,color:Color(0xFF18263C))),const SizedBox(height:7),Text(_value(offer,'description'),maxLines:3,overflow:TextOverflow.ellipsis,style:const TextStyle(height:1.45,color:Color(0xFF5F6E85))),if(_value(offer,'coverage_details').isNotEmpty)...[const SizedBox(height:12),Text(_value(offer,'coverage_details'),maxLines:2,overflow:TextOverflow.ellipsis,style:const TextStyle(color:Color(0xFF40516B)))],if(_value(offer,'discount_details').isNotEmpty)...[const SizedBox(height:10),_infoLine(Icons.sell_outlined,_value(offer,'discount_details'))],const SizedBox(height:12),_infoLine(Icons.event_outlined,'Offer valid through ${_date(offer['expiry_date'])}'),..._requests.where((request)=>_value(request,'offer_id')==_value(offer,'id')&&!['CANCELLED','COMPLETED'].contains(_value(request,'status'))).map((request)=>Padding(padding:const EdgeInsets.only(top:10),child:_status(_value(request,'status')))),const SizedBox(height:14),SizedBox(width:double.infinity,child:OutlinedButton(onPressed:()=>_showDetails(offer),child:const Text('View details')))]));
  Widget _providerIcon()=>Container(width:44,height:44,decoration:BoxDecoration(color:const Color(0xFFEAF0FF),borderRadius:BorderRadius.circular(13)),child:const Icon(Icons.shield_outlined,color:AppColors.indigo));
  Widget _infoLine(IconData icon,String title)=>Row(children:[Icon(icon,size:16,color:AppColors.indigo),const SizedBox(width:7),Expanded(child:Text(title,style:const TextStyle(fontSize:12,color:Color(0xFF60708A))))]);
  void _showDetails(Map<String, dynamic> offer) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (sheetContext) {
        var consent = false;
        final id = _value(offer, 'id');

        return StatefulBuilder(
          builder: (context, setSheet) => Container(
            height: MediaQuery.of(context).size.height * .9,
            decoration: const BoxDecoration(
              color: Color(0xFFF7F9FC),
              borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
            ),
            child: Column(
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(18, 12, 18, 8),
                  child: Row(
                    children: [
                      const Expanded(
                        child: Text('Offer details', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
                      ),
                      IconButton(
                        onPressed: () => Navigator.pop(sheetContext),
                        icon: const Icon(Icons.close),
                      ),
                    ],
                  ),
                ),
                Expanded(
                  child: ListView(
                    padding: const EdgeInsets.fromLTRB(18, 0, 18, 15),
                    children: [
                      _detailSection(
                        _value(offer, 'partner_name', 'Insurance provider'),
                        _value(offer, 'partner_type'),
                      ),
                      _detailSection(
                        _value(offer, 'title', 'Insurance offer'),
                        '${_title(_value(offer, 'insurance_category', 'OTHER'))}\n\n${_value(offer, 'description')}',
                      ),
                      _detailSection(
                        'Coverage and benefits',
                        '${_value(offer, 'coverage_details', 'No coverage details provided.')}\n\n${_value(offer, 'benefits')}',
                      ),
                      _detailSection('Eligibility', _value(offer, 'eligibility_criteria', 'Not specified')),
                      _detailSection('Exclusions and limitations', _value(offer, 'exclusions', 'Not specified')),
                      _detailSection(
                        'Price and policy term',
                        '${_value(offer, 'pricing_details', 'Pricing not provided')}\n${_value(offer, 'policy_term')}',
                      ),
                      _detailSection(
                        'Offer validity',
                        '${_date(offer['start_date'])} – ${_date(offer['expiry_date'])}',
                      ),
                      _detailSection(
                        'Terms and conditions',
                        _value(offer, 'terms_and_conditions', 'Review the official provider terms before making a decision.'),
                      ),
                      if (_value(offer, 'policy_document_url').startsWith('https://'))
                        TextButton.icon(
                          onPressed: () async {
                            final uri = Uri.tryParse(_value(offer, 'policy_document_url'));
                            if (uri != null) {
                              await launchUrl(uri, mode: LaunchMode.externalApplication);
                            }
                          },
                          icon: const Icon(Icons.open_in_new),
                          label: const Text('Open policy document'),
                        ),
                      _detailSection(
                        'Partnership disclosure',
                        '${_value(offer, 'partnership_disclosure', 'No additional partnership disclosure provided.')}\n${_value(offer, 'commission_disclosure')}',
                      ),
                      _detailSection('Important information', _value(offer, 'resident_disclosure')),
                    ],
                  ),
                ),
                Container(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 18),
                  decoration: const BoxDecoration(
                    color: Colors.white,
                    border: Border(top: BorderSide(color: Color(0xFFE4E9F1))),
                  ),
                  child: Column(
                    children: [
                      CheckboxListTile(
                        value: consent,
                        controlAffinity: ListTileControlAffinity.leading,
                        contentPadding: EdgeInsets.zero,
                        title: Text(
                          'I voluntarily request contact from ${_value(offer, 'partner_name', 'this provider')} about this offer. I consent to sharing my name and mobile number with this provider for this request only. A request does not require me to purchase insurance.',
                          style: const TextStyle(fontSize: 12, height: 1.35),
                        ),
                        onChanged: (value) => setSheet(() => consent = value ?? false),
                      ),
                      SizedBox(
                        width: double.infinity,
                        child: FilledButton(
                          onPressed: consent && !_submitting.contains(id)
                              ? () {
                                  Navigator.pop(sheetContext);
                                  _requestCallback(offer);
                                }
                              : null,
                          child: Text(_submitting.contains(id) ? 'Submitting…' : 'Request a callback'),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _detailSection(String heading,String content)=>Container(margin:const EdgeInsets.only(bottom:11),padding:const EdgeInsets.all(15),decoration:BoxDecoration(color:Colors.white,borderRadius:BorderRadius.circular(15),border:Border.all(color:const Color(0xFFE3E9F2))),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Text(heading,style:const TextStyle(fontWeight:FontWeight.w800,color:Color(0xFF22324A))),if(content.trim().isNotEmpty)...[const SizedBox(height:7),Text(content,style:const TextStyle(height:1.45,color:Color(0xFF5E6E85)))]]));
  List<Widget> _requestList() {
    if (_requests.isEmpty) {
      return [_empty('No requests yet', 'When you request a callback, its status will appear here.')];
    }
    return _requests.map((request) {
      final status = _value(request, 'status', 'REQUESTED');
      final nextStep = switch (status) {
        'REQUESTED' => 'The society team will review your request.',
        'SHARED_WITH_PARTNER' => 'Your name and mobile number were shared with the provider.',
        'CONTACTED' => 'The provider has reported that they contacted you.',
        'COMPLETED' => 'The referral process is complete. This does not mean a policy was purchased.',
        'CANCELLED' => 'This contact request was cancelled.',
        _ => 'Check back for request updates.',
      };
      final id = _value(request, 'id');
      return Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: const Color(0xFFE2E8F1)),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(_value(request, 'offer_title', 'Insurance offer'), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
          const SizedBox(height: 4),
          Text(_value(request, 'partner_name', 'Provider'), style: const TextStyle(color: Color(0xFF687891))),
          const SizedBox(height: 12),
          Row(children: [
            _status(status),
            const Spacer(),
            Text('Requested ${_date(request['requested_at'])}', style: const TextStyle(fontSize: 11, color: Color(0xFF75829A))),
          ]),
          const SizedBox(height: 9),
          Text(nextStep, style: const TextStyle(fontSize: 13, color: Color(0xFF52627A))),
          const SizedBox(height: 4),
          Text('Last update ${_date(request['last_status_updated_at'])}', style: const TextStyle(fontSize: 11, color: Color(0xFF75829A))),
          if (status == 'REQUESTED' || status == 'SHARED_WITH_PARTNER')
            Align(
              alignment: Alignment.centerRight,
              child: TextButton(
                onPressed: _cancelling.contains(id) ? null : () => _cancel(request),
                child: Text(_cancelling.contains(id) ? 'Cancelling…' : 'Cancel request'),
              ),
            ),
        ]),
      );
    }).toList();
  }
  Widget _status(String value)=>Container(padding:const EdgeInsets.symmetric(horizontal:10,vertical:7),decoration:BoxDecoration(color:value=='COMPLETED'?const Color(0xFFE7F6EF):const Color(0xFFEAF0FF),borderRadius:BorderRadius.circular(30)),child:Text(_title(value),style:const TextStyle(color:AppColors.indigo,fontSize:12,fontWeight:FontWeight.w700)));
  Widget _empty(String heading,String message)=>Container(margin:const EdgeInsets.only(top:75),padding:const EdgeInsets.all(24),child:Column(children:[const Icon(Icons.shield_outlined,size:42,color:Color(0xFF8290A5)),const SizedBox(height:12),Text(heading,style:const TextStyle(fontWeight:FontWeight.w800,fontSize:17)),const SizedBox(height:5),Text(message,textAlign:TextAlign.center,style:const TextStyle(color:Color(0xFF6F7D94)))]));
}
