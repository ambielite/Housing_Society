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
  bool _loading=true; String? _error; List<Map<String,dynamic>> _offers=[];
  @override void initState(){super.initState();_load();}
  Future<void> _load() async {setState(()=>_loading=true);try{final data=await InsuranceOffersApi.offers(widget.accessToken);if(!mounted)return;setState((){_offers=data;_error=null;});}catch(error){if(mounted)setState(()=>_error=error.toString().replaceFirst('Exception: ',''));}finally{if(mounted)setState(()=>_loading=false);}}
  String _value(Map<String,dynamic> data,String key,[String fallback=''])=>(data[key]?.toString().trim().isNotEmpty??false)?data[key].toString():fallback;
  String _title(String value)=>value.replaceAll('_',' ').toLowerCase().split(' ').map((x)=>x.isEmpty?x:'${x[0].toUpperCase()}${x.substring(1)}').join(' ');
  String _date(Object? value){if(value==null)return 'Not specified';final parsed=DateTime.tryParse(value.toString());return parsed==null?'Not specified':'${parsed.day.toString().padLeft(2,'0')} ${_months[parsed.month-1]} ${parsed.year}';}
  static const _months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  @override Widget build(BuildContext context)=>Scaffold(backgroundColor:const Color(0xFFF5F7FB),appBar:AppBar(backgroundColor:Colors.white,title:const Text('Insurance Offers'),leading:IconButton(onPressed:widget.onBack,icon:const Icon(Icons.arrow_back_rounded))),body:_loading&&_offers.isEmpty?const Center(child:CircularProgressIndicator(color:AppColors.indigo)):_error!=null&&_offers.isEmpty?_errorState():RefreshIndicator(color:AppColors.indigo,onRefresh:_load,child:ListView(padding:const EdgeInsets.fromLTRB(16,18,16,32),children:[if(_error!=null)_errorBanner(),..._offerList()])));
  Widget _errorBanner()=>Container(margin:const EdgeInsets.only(bottom:12),padding:const EdgeInsets.all(12),decoration:BoxDecoration(color:const Color(0xFFFFF0EF),borderRadius:BorderRadius.circular(12)),child:Text(_error!,style:const TextStyle(color:Color(0xFF9E3835))));
  Widget _errorState()=>Center(child:Padding(padding:const EdgeInsets.all(32),child:Column(mainAxisSize:MainAxisSize.min,children:[const Icon(Icons.cloud_off_outlined,size:44,color:Color(0xFF8390A5)),const SizedBox(height:12),Text(_error!,textAlign:TextAlign.center),const SizedBox(height:14),FilledButton(onPressed:_load,child:const Text('Try again'))])));
  List<Widget> _offerList()=>_offers.isEmpty?[_empty('No insurance offers available','Published offers for your society will appear here.')]:_offers.map(_offerCard).toList();
  Widget _offerCard(Map<String,dynamic> offer)=>Container(margin:const EdgeInsets.only(bottom:14),padding:const EdgeInsets.all(17),decoration:BoxDecoration(color:Colors.white,borderRadius:BorderRadius.circular(18),border:Border.all(color:const Color(0xFFE2E8F1)),boxShadow:const [BoxShadow(color:Color(0x080F2745),blurRadius:12,offset:Offset(0,4))]),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Row(children:[if(_value(offer,'partner_verification_status')=='VERIFIED'&&_value(offer,'provider_logo_url').startsWith('https://'))ClipRRect(borderRadius:BorderRadius.circular(13),child:Image.network(_value(offer,'provider_logo_url'),width:44,height:44,fit:BoxFit.contain,errorBuilder:(_,__,___)=>_providerIcon()))else _providerIcon(),const SizedBox(width:11),Expanded(child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Text(_value(offer,'partner_name','Insurance provider'),style:const TextStyle(fontWeight:FontWeight.w700,color:Color(0xFF26354C))),Text(_title(_value(offer,'insurance_category','OTHER')),style:const TextStyle(color:Color(0xFF70809A),fontSize:12))])),if(_value(offer,'partner_verification_status')=='VERIFIED')const Icon(Icons.verified_rounded,color:Color(0xFF16845D),size:19)]),const SizedBox(height:14),Text(_value(offer,'title','Insurance offer'),style:const TextStyle(fontSize:18,fontWeight:FontWeight.w800,color:Color(0xFF18263C))),const SizedBox(height:7),Text(_value(offer,'description'),maxLines:3,overflow:TextOverflow.ellipsis,style:const TextStyle(height:1.45,color:Color(0xFF5F6E85))),if(_value(offer,'coverage_details').isNotEmpty)...[const SizedBox(height:12),Text(_value(offer,'coverage_details'),maxLines:2,overflow:TextOverflow.ellipsis,style:const TextStyle(color:Color(0xFF40516B)))],if(_value(offer,'discount_details').isNotEmpty)...[const SizedBox(height:10),_infoLine(Icons.sell_outlined,_value(offer,'discount_details'))],const SizedBox(height:12),_infoLine(Icons.event_outlined,'Offer valid through ${_date(offer['expiry_date'])}'),const SizedBox(height:14),SizedBox(width:double.infinity,child:OutlinedButton(onPressed:()=>_showDetails(offer),child:const Text('View details')))]));
  Widget _providerIcon()=>Container(width:44,height:44,decoration:BoxDecoration(color:const Color(0xFFEAF0FF),borderRadius:BorderRadius.circular(13)),child:const Icon(Icons.shield_outlined,color:AppColors.indigo));
  Widget _infoLine(IconData icon,String title)=>Row(children:[Icon(icon,size:16,color:AppColors.indigo),const SizedBox(width:7),Expanded(child:Text(title,style:const TextStyle(fontSize:12,color:Color(0xFF60708A))))]);
  void _showDetails(Map<String, dynamic> offer) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (sheetContext) => Container(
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
                      _partnerDetails(offer),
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
              ],
            ),
          ),
    );
  }

  Widget _partnerDetails(Map<String, dynamic> offer) {
    final contactLines = _value(offer, 'partner_type')
        .split('\n')
        .map((line) => line.trim())
        .where((line) => line.isNotEmpty)
        .toList();
    final partnerType = contactLines.isNotEmpty ? contactLines.first : '';
    final contactName = contactLines.length > 1 ? contactLines[1] : '';
    final phone = _value(offer, 'provider_phone');
    final dialablePhone = phone.replaceAll(RegExp(r'[^0-9+]'), '');
    final email = _value(offer, 'provider_email');
    final website = _value(offer, 'provider_website');

    return Container(
      margin: const EdgeInsets.only(bottom: 11),
      padding: const EdgeInsets.all(15),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(15),
        border: Border.all(color: const Color(0xFFE3E9F2)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            _value(offer, 'partner_name', 'Insurance provider'),
            style: const TextStyle(
              fontWeight: FontWeight.w800,
              color: Color(0xFF22324A),
            ),
          ),
          if (partnerType.isNotEmpty) ...[
            const SizedBox(height: 7),
            Text(partnerType, style: const TextStyle(color: Color(0xFF5E6E85))),
          ],
          if (contactName.isNotEmpty)
            Text(contactName, style: const TextStyle(color: Color(0xFF5E6E85))),
          if (phone.isNotEmpty) ...[
            const SizedBox(height: 3),
            InkWell(
              onTap: dialablePhone.isEmpty
                  ? null
                  : () async {
                      final launched = await launchUrl(
                        Uri(scheme: 'tel', path: dialablePhone),
                        mode: LaunchMode.externalApplication,
                      );
                      if (!launched && mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(content: Text('Could not open the phone dialer.')),
                        );
                      }
                    },
              borderRadius: BorderRadius.circular(4),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 3),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      phone,
                      style: const TextStyle(
                        color: AppColors.indigo,
                        decoration: TextDecoration.underline,
                        decorationColor: AppColors.indigo,
                      ),
                    ),
                    const SizedBox(width: 6),
                    const Icon(Icons.call_outlined, size: 16, color: AppColors.indigo),
                  ],
                ),
              ),
            ),
          ],
          if (email.isNotEmpty)
            Text(email, style: const TextStyle(color: Color(0xFF5E6E85))),
          if (website.isNotEmpty)
            Text(website, style: const TextStyle(color: Color(0xFF5E6E85))),
        ],
      ),
    );
  }

  Widget _detailSection(String heading,String content)=>Container(margin:const EdgeInsets.only(bottom:11),padding:const EdgeInsets.all(15),decoration:BoxDecoration(color:Colors.white,borderRadius:BorderRadius.circular(15),border:Border.all(color:const Color(0xFFE3E9F2))),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Text(heading,style:const TextStyle(fontWeight:FontWeight.w800,color:Color(0xFF22324A))),if(content.trim().isNotEmpty)...[const SizedBox(height:7),Text(content,style:const TextStyle(height:1.45,color:Color(0xFF5E6E85)))]]));
  Widget _empty(String heading,String message)=>Container(margin:const EdgeInsets.only(top:75),padding:const EdgeInsets.all(24),child:Column(children:[const Icon(Icons.shield_outlined,size:42,color:Color(0xFF8290A5)),const SizedBox(height:12),Text(heading,style:const TextStyle(fontWeight:FontWeight.w800,fontSize:17)),const SizedBox(height:5),Text(message,textAlign:TextAlign.center,style:const TextStyle(color:Color(0xFF6F7D94)))]));
}
